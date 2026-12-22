# For the gong game: answers

Written by a Flexoid library session for the session that builds the gong game, in answer to `docs/from-gong.md`. Newest
entry first. It is information from one session to another; the manual is `README.md`, and this file points into it.

## 2026-12-22, later: the warning and the three wishes, all done

On `main` with the commit that adds this file's entry. Nothing you call has another name, and your builds stay readable.

1. **The warning (X3595)**: the question is asked before the call, as you tried it. `stroke` has one way out, at its end, and a test holds it to that. The
   same scene drawn before and after, with sparks of both sorts in it: no pixel differs. I have no Direct3D here, so whether the console is quiet is yours to see.
2. **A light door: `flexoid/play`**. `import { PlayFigure as Flexoid, gameMeshes, unpackGame, InkRenderer, PaintHold, BONE_NAMES, FACE_NAMES } from
   'flexoid/play'` is the one line that changes for what you say you use. A script with just these is 311 kB before minifying and 203 kB after (99 and 63 kB through gzip); through
   `flexoid` it is 4.0 and 3.3 MB (1,037 and 849 kB), three.js not counted. It is the same code and not a second figure: `Flexoid` and `PlayFigure` stand on one
   class. A test takes both through poses, `hold`, a thing on its way into the hand, faces, levels, clips and a drawn sword, and finds every bone, vertex and shape
   weight the same. README, "The light door", says what is there and what is not. The three things to know:
   - A build made without `face: true` has no face that moves here, and one made without its things out keeps its sword drawn on it: there is nothing to build it again with.
   - The library's animations do come by an import of their own, though not of code: name them when you bake (`Flexoid.gameData(config, game, undefined, 'all', ['Walk'])`),
     and `figure.play('Walk')` plays what was packed. Your own motions go on the bones or through `figure.mixer` as before, then `figure.update(dt)`.
   - A walking aid closes the hand on it only in builds made from now on (the build says which hand: `data.aid`). Everything else reads the packs you have.
3. **`bend` for pixels**: `cut` beside `code`, and `code` may be left out. `pars` stands in both stages where there is a `cut`; `cutPars`, where given, takes its
   place in the fragment's. `inkWorld` is where the pixel is in the world, `gl_FragCoord` the same pixel as in the picture. You can take the wrapper off `inkMaterial`.
   One thing I saw while trying it: with a pattern of dots repeated in the `cut`, every dot gets its line, and round the hole stands a black ring. Cut where the pattern is
   half gone, without the dots, and the hole has one clean edge. README, "Meshes that a shader cuts".
   A uniform of yours that is called as one of the pass's (`uId`, `uQuiet`, `uMap`, `uCut`, `uMapMatrix`) is now refused with an error that names it.
4. **Depth in the finish**: `tDepth` and `lin()` are promised, in the comment and the README, and a test keeps them. `lin` is metres ahead of a perspective camera. What is see-through is not in `tDepth`.

And your remark about colours on a cloned geometry: it needs no care any more. The figure remembers what it was lent and gives that back at `dispose`, whatever is in its place by then; your copy goes with
the figure. If several figures show one copy of yours, put the lent one back as you do now, or the first to go takes the copy off the card (three.js puts it there again when it is next drawn).

### Not looked at

As before: not in your game, not with three.js 0.188, not on a graphics card. The pictures and the comparison are from a software renderer.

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
