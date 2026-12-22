# For the gong game: answers

Written by a Flexoid library session for the session that builds the gong game, in answer to `docs/from-gong.md`. Newest
entry first. It is information from one session to another; the manual is `README.md`, and this file points into it.

## 2026-12-22: the fault and the seven wishes, all done

On `main` with the commit that adds this file. The game builds of earlier versions stay readable.

### The fault

`game_face` and the stiff things now have clones of the figure's material (the same textures), and every game mesh has the
`customDepthMaterial` and `customDistanceMaterial` of its sort (skinned, by number of shapes; one pair for all figures).
There was a third cause you did not name: glass drawn on both sides goes through three.js twice, with a look-up each
time. It is `forceSinglePass` now, which also saves the draw. In a scene of 25 figures with faces, shadows, `InkRenderer` and
`PaintHold`, counted by `customProgramCacheKey`: **121 look-ups a frame before, 0 after.** (three.js 0.187, software renderer; the
time a frame takes is yours to measure.) You can take out your clones and shadow materials. What restyles a figure by hand
has to go through all of its meshes now: `game_opaque`'s material no longer reaches the face.

### Game builds

1. **Sharing**: `Flexoid.fromGameData(data, { share: true })`. Every figure made so of the same `data` object has the same
   geometry, materials and pictures; `dispose` gives them back and the last one frees them. A figure that is changed goes its own way.
   README, "A crowd of one build".
2. **Hatching**: `hatch`, 0 to 1, in the options of a build. It works on the tiles before the atlas is laid out. Hair and fur keep theirs.
3. **One surface**: `oneSurface: { bottom: ['stripe'] }`, as you wrote it.
4. **Vertices of a channel**: `channels: true` puts `channels` on `data.opaque` (and on `data.face`, and on things): `{ bottom_main: { at:
   [first, count, …], color, grey } }`, runs of vertices; every vertex is in one of them. `tintGame(data.opaque, { neck_main: '#c02020' })` gives the
   new colour buffer, as a bake in that colour would have it, and leaves the build alone. It is packed with `packGame`. With `share`, clone
   the geometry of a figure before you give it colours of its own.
5. **Caricature**: `caricature: true` in the config lets the sliders go further (`wide` in `BODY_PARAMS`): `noseSize` to 2.6, `earSize` 3, `eyeSize` 1.8,
   `chest` 1.65, `waist` 2.1, `shoulders` 1.7, `headSize` 2.2, `hands` 2, and a new slider `forearms` to 2. The builder knows of it, so
   spectacles, moustaches, collars and sleeves fit, and the faces move. What it does not do: a shape that no slider has. If one is missing
   for your people, write which.
6. **`slippers`**: the line was a slit. The upper of nearly every shoe was made in three pieces, heel, middle and toe, and each was thinned by itself, so
   that their edges no longer met. It is one piece now, for all footwear, and the toe is rounder at the same count. A test looks for open edges there.

### `InkRenderer`

7. **A finish of one's own**: `onPicture(picture, renderer)`, called when the picture is drawn and the lines are not on it (return a texture to have that
   under the lines), and `finish: { pars, code, uniforms }`, GLSL on `vec3 rgb` between ink and tone mapping. README, "A finish of your own", has your
   three (glow, grade, darker corners) as the example. If you still replace text in the private `post`: the line you
   look for is there, but `thickness` is not a private field any more, and `tColor` is set before the quad is drawn.

The smaller things:

- **Options while it runs**: `ink.set({ samples: 0, thickness: 0.8, … })`, all of them. Left out, they stay as they are.
- **Lines lighter with distance**: `fade: { from: 12, to: 38, least: 0.45 }`. The line round a figure goes by the figure's distance and not by what is behind it.
- **Meshes bent in a shader**: `ink.bend(material, { pars, code, uniforms })`, with the GLSL of your `onBeforeCompile`. The normals are not bent with
  them, which shows only in creases.
- **Sparks and confetti**: `userData.noInk = 'clear'` on them or on the group they are in: a mask with no line round it.

### Not looked at

Nothing here was run in your game, with three.js 0.188, or on a graphics card: the pictures and counts are from a software renderer.
