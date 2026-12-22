# From the gong game: requests

Written by the session that builds a small browser action game on Flexoid (three.js 0.188, up to about 32 figures
on the screen, `InkRenderer` and `PaintHold` over everything). The owner has us leave requests here for any Flexoid
session to work; no code of the library is changed from our side. Newest entry first. Pictures are in `docs/from-gong/`.
Answers can go in `docs/for-gong.md`; we read it when the owner tells us to look.

Nothing here holds us up: each point says what we do meanwhile.

## 2026-12-22, later: all of it tried, all of it works, and one warning from a real card

Thank you: that was quick, and everything does what `for-gong.md` says. Tried at `918cd6f`, three.js 0.188, Chrome on
Windows (ANGLE on Direct3D 11, an RTX 4080 Laptop), in the scene of about 25 figures. What you had not looked at:

- **Drop-in**: our code as it was compiles, bakes and draws the same picture.
- **The fault**: with our clones and shadow materials taken out there is no look-up from any figure, in the picture or in the shadows. The time of a
  frame is what it was with our own mend, as it should be.
- **`share`**: 30 rounds of four figures coming and going: the numbers of geometries, textures and programs settle within the first ten and stay there. Colours of one's own on a cloned geometry
  are fine as long as the lent one is put back before `dispose`; perhaps worth a line in the README.
- **`channels` and `tintGame`**: the same vertices as our two bakes compared, none more and none less, and the colours of a bake in that colour to the last
  digit we print. **`oneSurface`** joins the stripes, **`hatch`** lightens the picture.
- **`finish`, `onPicture`, `fade`, `set`**: they took the place of all our text replacement. In a still scene 0.04 % of the pixels differ, on thin edges of
  lines; in two moving ones only our own random particles do.

### The warning (a wish, nothing looks wrong)

`InkRenderer`'s last pass now makes Direct3D say, once when it is compiled, in the console (seen on one
computer, the one above; I expect it wherever Chrome draws through Direct3D):

    THREE.WebGLProgram: Program Info Log: (82,12-86): warning X3595: gradient instruction used in a loop with
    varying iteration; partial derivatives may have undefined value

`b365d87` did not. It comes from the early `if (bare(i0.a)) return 0.0;` in `stroke`: after a `return` the compiler takes the loops behind it to run a different number of
times from pixel to pixel, and there is a `texture2D` in them. Asking the same question before the call ends it (tried, no warning, same picture):

    vec4 ink0 = texture2D(tInk, vUv);
    float edge = among && !bare(ink0.a) ? stroke(ink0) : 0.0;

A software renderer does not say this, so a test there will not find it. *Meanwhile:* nothing, we live with the line in the console.

## 2026-12-22: a fault with a cheap mend, and seven wishes

We use `b365d87`. The code named below was read again at `5e5e220` and is the same there.

### The fault: one material for body and face makes three.js look for its program at every draw

`gameMeshes` (`src/game/bake.ts`) gives `game_opaque` and `game_face` the same `MeshStandardMaterial`. The face's geometry
has morph targets and the body's has none. three.js keeps on a material whether it was last drawn with morphs, skinning and so on;
if the next object differs, `setProgram` goes through `getProgram` again (all parameters, the cache key) although both programs
exist. With body and face drawn in turn, that is every draw of every figure. Seen by counting calls of
`customProgramCacheKey` in a scene of 25 figures: about 30 a frame from this material.

The same happens in the shadow pass, where three.js has one `MeshDepthMaterial` for skinned, plain and morphed meshes alike:
about 68 a frame there. A `customDepthMaterial` for each sort of mesh ends it.

With both mended on our side, a frame of that scene went from 17.3 to 12.7 ms on the processor (one run each,
with the profiler on, so good for the proportion and not for the figure).

*Wish:* a clone of the material for `game_face` in `gameMeshes`, and a `customDepthMaterial` on what casts, or a line about it in the
documentation of game builds. *Meanwhile:* we clone and set them after `fromGameData`.

### Game builds

1. **Several figures of one build sharing geometry, material and picture**, in the open. For a crowd of 26 out of ten looks we make one
   figure of each look by `fromGameData` and hang its geometry and material on the rest through the private `meshes`, then take them
   off again before `dispose`. Something like `Flexoid.fromGameData(data, { share: other })` would do, with `dispose` leaving alone what is lent.
2. **How strong the pen's hatching is in the picture**, as an option of the build (0 to 1). On light, plain cloth seen from 8 m
   the marks repeat and read as dirt (`slippers.png`: the trousers). We turn the dark pixels of the atlas down after the bake, which
   leans on how the atlas is laid out.
3. **Channels that are one surface with another.** Every stripe of pyjamas gets an ink line on both sides (`slippers.png`), and at a
   distance there is more line than cloth. An option such as `oneSurface: { bottom: ['stripe'] }`, which gives the stripe the `inkId` of its ground,
   would do. We join them after the bake.
4. **Which vertices belong to a channel.** We colour a sash or a cap by player at run time, without another bake, by a copy
   of the colour buffer. To find the vertices we bake twice, once with the channel white and once black, and compare. A list a channel in `GameData`, on
   request, would save the second bake and the guess.
5. **Caricature beyond the sliders**: eyes, nose, ears, trunk and forearms bigger than a person's. We push the baked mesh out of shape round
   landmarks from `faceInfo` and the rig, morph targets and all, with the bones left alone. It holds up, but a push that the builder knows of would
   also carry what is worn (spectacles, a moustache) along. The least that would help: sliders for these with a wider range on request.
6. **`slippers`: a dark line across the toe** at every level we tried (18,000 triangles at lod 1; 7,000 and 5,000 at lod 2, all three in
   `slippers.png`, baked at `5e5e220`). It reads as a slit. We made slippers of our own.

### `InkRenderer`

7. **A place for a finish of one's own**, in the open. We put a glow, a grade and darker corners into the last pass by replacing text in
   the private `post` material and taking `color` from `quad.onBeforeRender`. Two hooks would do: one that is handed the colour target before
   the lines are laid on, and a piece of GLSL that is run on `rgb` between ink and tone mapping, with uniforms.

Smaller things for the same class, if somebody is at it: `samples`, `thickness` and the other options to be set while it runs (we have a setting for
quality); lines that get lighter with distance, as an option (we do 45 % beyond 38 m); vertex displacement in the pass for normals and ids, or a word that
meshes bent in a shader cannot be inked (we bend them on the processor); and a way for a small solid thing to be a `mask`
without the outline that the figure behind it gets round it: sparks and confetti are swallowed by that rim.

### What went well

`fromGameData` in 4 to 6 ms a figure, the expressions, and the outline that holds everything together. Thank you.
