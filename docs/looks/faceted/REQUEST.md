# A new look: big flat triangles ("faceted")

Written 2026-12-26 for a session that works on the branch `look/faceted`. The same request, with its own pictures, went to the four libraries that draw one game together: Flexoid (people), Flexitect (buildings), Flexenv (land) and Flexvis (effects). The part "What the look is" has the same words in all four, so that what they draw fits together.

## What is wanted

The library's owner saw the pictures in `references/` and wants a game to look like them. In the owner's words:

> All the images show pretty big triangles, with flat shading on the models, and even the visual fx have them. I love it and i want it.

So the triangles are the point. Everything is built from triangles that are big enough to be seen as triangles, and each triangle is one flat patch of colour.

The owner also expects it to be faster: "that should improve performance also, for a double win". Fewer and bigger triangles, and simpler surfaces, should cost less than today's looks. That is an aim, not a rule: a look that is a little slower is still accepted if it looks right. Report the numbers either way.

## The pictures

`references/` holds eight pictures. `anchor-a.jpg` and `anchor-b.jpg` are the two pictures the owner first liked. The six others were painted in their style for this library.

They are paintings from a picture service. They are a target for the eye. Do not use them, or parts of them, as textures. The look is made by rules, like everything else in the library.

Two things in them are habits of painting and are not wanted: the dark frame round the edges, and the canvas grain that lies over the whole picture.

## What the look is

These rules are the same in all four libraries.

1. **Triangles you can see.** A surface is cut into triangles that a player sees as triangles at the distance a game is played from. As a guide for the length of an edge:

   | On | An edge is about |
   |---|---|
   | A person's body and clothes | 6 to 10 cm |
   | A face and the hands | 2 to 3 cm |
   | A thing a person carries | 3 to 6 cm |
   | A building, a cart, a rock, the trunk of a tree | 25 to 50 cm |
   | Ground and water near the camera | 0.5 to 1 m, and larger with distance, so that triangles stay about the same size on the screen |
   | The crown of a tree, a cloud, the sky | as large as keeps the shape |
   | An effect (a flame, smoke, a trail, a shield) | 5 to 30 cm, by the size of the effect |

2. **Flat shading.** One triangle has one direction for the light and one tone. Nothing is smoothed across an edge.
3. **Each triangle has its own tone.** It is the surface's colour, moved a little lighter or darker and a little warmer or colder, by up to about a tenth. The tone belongs to the triangle. It does not change with time, with the camera or with the pose.
4. **Irregular.** The triangles are not a regular grid. Neighbours differ in size and direction, as in the pictures.
5. **Angular outlines.** The edge of a thing against the sky shows its corners. A round thing is not round.
6. **No lines, no relief, no gloss.** No drawn outlines, no fine relief on a surface, no shine. What a surface is made of is told by its colours and by how its triangles lie.
7. **Brush strokes inside a triangle** are in the pictures and are the least important part. Add a faint grain inside each triangle only if it costs next to nothing. Never lay a filter over the whole screen: it would swim when the camera moves.
8. **Light.** The pictures have one warm light and one cold one: fire and night, or sun and sky. The look takes the light the scene gives it. It should stand up in plain daylight as well as by a fire at night; half of the pictures are in daylight for that reason.
9. **A look of its own, beside the ones there are.** Its name is `faceted` in all four libraries. Every look that exists today stays as it is, to the last pixel: other projects use it.

## How to work

- **The branch.** Work only on `look/faceted`. Commit each step and push the branch. Never push to `main`: another session works there at the same time. Take `main` into the branch when you need something from it.
- **The renderer.** Use whichever of the library's renderers runs where you work and gives you pictures you can look at. The game that asks draws with the C++ renderer on Vulkan, so the look is needed there in the end. Without a graphics card, try Vulkan in software first (Mesa's lavapipe). If that does not work, build and see the look in the other renderer, write the C++ side as well, and say which is which.
- **Say what you saw.** For every part, write whether you saw it drawn, and with which renderer, or only wrote it. Nobody has measured anything on a handheld from where you work; do not guess such numbers.
- **Files the libraries share.** Some files are the same in all four libraries (the shared `flex` folder, where the library has one). Do not change them on this branch: three other sessions are doing the same work in the other libraries at this moment. Write what the look needs from them into `docs/looks/faceted/SHARED.md`.
- **Tests.** The library's tests pass on the branch before you call a step done, and the pictures of the looks that exist do not change.
- **This repository's own rules** in `CLAUDE.md` hold, as always.

## What to hand over

1. **A first picture, early.** The subject of reference 1, drawn by the library in the new look, beside the reference. Put it in `docs/looks/faceted/results/` and push. One honest picture after a short time is worth more than a finished look after a long one.
2. Then the rest of the list below, each with a picture.
3. **`docs/looks/faceted/REPORT.md`**, kept up to date: what is done, what you saw drawn and where, what is only written, the numbers, and what is still open.
4. **The numbers:** triangles for the same subject in today's default look and in `faceted`, and the time to draw it where you can measure one.

## For this library: people

The six pictures: (1) a woman in a long robe, from the front, by firelight; (2) the same woman from the side and from behind; (3) a man in a leather coat with a sword, by firelight; (4) the same man in the middle of a cut, in daylight; (5) an old man in a robe with a flame over his hand, in daylight; (6) a heavy-set woman in a quilted jacket and an apron, in daylight. Three of them have slate-blue skin (about `#566f83`) and amber eyes; that is a skin colour a game sets, nothing more.

**The owner wants the shapes as well as the surface.** Asked whether the look should change only the surface or the shapes of people too, the owner chose "Shapes as well". So `faceted` has its own shapes: the faces and bodies of the pictures are more real than the default look's. Adult proportions, a smaller head and smaller eyes than the inked look, a face with planes (brow, cheekbone, jaw, the bridge of the nose), hands with knuckles.

What to make, in this order:

1. **One body in the new look**, the woman of picture 1 in a robe and a sash: skin, face, hair, robe, shoes. This is the first picture.
2. **The face.** Smaller triangles there. The eyes stay clear and can glow a little (the amber eyes). Blinking, looking and the shapes of the mouth for speech still work, and a face still reads in a close shot.
3. **Hair** as a few chunky shards, not strands.
4. **Clothes and gear:** cloth, leather, quilting, metal, each told by colour and by how its triangles lie. Studs, buckles and seams are a few triangles, not a texture.
5. **Every body the library can already make** comes out in the new look from the same description: every build, age and sex, every part in the catalogue. Say which parts are not done.
6. **Movement.** The triangles belong to the body and move with it. No triangle changes its tone or flickers while a clip plays. Joints do not tear open.
7. **Seen from far**, a body has fewer triangles, and the step from one count to the next is not seen as a jump in the look.
8. **Animals and monsters** after people. Say what they would take.

The style dial today has four stops (realistic, a storybook's paint, the inked comic, a flat cartoon) with the parts `shape`, `surface`, `lines` and `motion`. `faceted` is a fifth look, with its own answer for each part. How it is chosen is yours to design; the four stops stay as they are.

## Correction of 26 December

Written 2026-12-26, after the owner had seen the pictures of this branch at 9a58c57. Where it says something else than the text
above, this holds. The owner's words:

> But something is missing in the faceted looks. In the images, triangles still have some texture on them, and some noise. And the triangles in the world are smaller, I think.

1. **Size and shape of the triangles of cloth.** In painting 1 a triangle of the robe is 5 to 7 cm long and about as broad, some
   thirty of them across the skirt. So: 6 to 10 cm everywhere on body and clothes, nearer 6, the longest side at most about twice
   the shortest, and no rows along the folds. A fold is made of many small triangles that turn, not of one long one. If that costs too much
   on a body far away, it is kept for the near levels, and `REPORT.md` says from which one on it is coarser.
2. **Tone between neighbours.** Neighbours differ nearly always, and gently: by about 12 of 255 in lightness (the median), a little
   warmer or colder too. The large form of light and shade stays smooth over them: the robe goes from lit orange on one side to nearly black on
   the other.
3. **Inside a triangle** (this takes the place of rule 7). In the paintings a triangle is not one flat colour:
   - its lightness changes slowly from one side to the other, by about 5 to 8 % of full, each in its own direction;
   - over that lies a fine grain of streaks, like dry paint brushed one way, 1 to 3 % of full, each triangle in its own direction;
   - often a thin lighter or darker line runs along an edge, like a crease in paper.

   It belongs to the triangle and moves with the body, never with the screen: no filter over the picture, no dark frame. It does not
   flicker: nothing in it is finer than about two pixels at 1080p, and it is gone where a triangle is smaller than about 20 pixels. Skin gets
   less of it than cloth, leather and hair. It is made in the shader from the triangle's own number; no texture is loaded.

   Measured as the spread of lightness in 5 × 5 pixels once a blur of 9 × 9 is taken away, the median over the picture, the paintings have a
   grain of 1.5 to 5.6, and the library's pictures had 0.7 to 1.1.
4. The numbers for tone and grain go to the other three libraries as well (`SHARED.md`).

Added the same day, after the pictures at eaf2824, by the session that watches this branch:

- "Streaks, like dry paint brushed one way" is to be read as fine and broken: many short, uneven dabs that begin and end inside the triangle, not
  lines across it, and weak. The slope and the crease carry more of the effect than they do. What is inside a triangle looks like paint and not like lines;
  the paintings' number for grain is not asked for, since part of it is the tooth of the paper, and no filter is laid over the picture.
- By day facets of cloth and leather are plainly lighter or darker than their neighbours. Lightness carries the difference.
- A sash has the cut and the tone of the robe it is on.

Added the same day, after the pictures at b8280b6, by the same session:

- **Cloth that hangs hangs in folds**, from where it is held down to its hem: skirts, robes below the waist, wide sleeves from the elbow, the tails of a coat. In shape where
  that is cheap, else in tone alone. A fold is 6 to 10 cm broad, light on the flank towards the fire and dark on the other. In a fold triangles are smallest, 2 to 4 cm, and long the way it runs.
- **Less chance**: a triangle of cloth has from about 0.7 to 1.45 times its colour, one of leather a little more either way. By day it is not to go flat for that.
- **What is not cloth follows the same rule: size, step, paint.** A blade is a row of small triangles, light and dark by turns; hair is many small pointed ones; so are
  boots, belts, buckles and straps. A face by day has triangles of 2 to 3 cm whose steps are gentler than those of cloth.
- Eyes that glow are amber, and light the lids a little.

Added the same day, after the pictures at 178347f, by the same session. Where it says something else than the list before it, this holds:

- **A fold is not a shape of its own.** In the painting the robe is a field of small triangles, about as long as broad, and the fold is only in their tones: a run of lighter ones
  beside a run of darker ones. Folds begin below the sash or the shoulder, widen towards the hem, and end; none runs the whole length, and no edge follows a fold for more than three or four
  triangles. So the triangles of cloth stay even, and the fold goes into the tone.
- **On clothes a triangle is 2 to 3 in a hundred of the near picture's width**, not 6 to 10. Where the mesh can not carry more corners at that cost, a net lies over the large ones in the pixel's shader, and it is
  read from a picture (an uneven net drawn once), never worked out for each pixel.
- **A blade is a few long flat sides along its length**, one bright, one grey, one dark, with a thin light edge; no bands across it.

Added the same day, after the pictures at b6529a9, by the same session, which finds the robe and the leather coat right and wants them left so:

- The ground under a figure is closed: small triangles in a quiet step, none darker than its neighbours by more than that, lit by the fire.
- A sash is treated as the robe is: small triangles, darker where it goes in under, a knot or at least a break where it hangs down.
- A side of a blade is of one tone, and its edge is lighter than its flat.
- The number of triangles of one person at each level is said beside today's look; a corner's shader is kept plain, and no table of more than a few numbers stands in a shader.
