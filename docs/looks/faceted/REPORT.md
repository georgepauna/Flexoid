# The faceted look: where it stands

Branch: `look/faceted`. Nothing of it is on `main`.

What was asked for is in `REQUEST.md`; what the look needs from files the libraries share is in `SHARED.md`. "Seen" means a
picture was drawn and looked at, and names the renderer: **three.js** is WebGL in Chromium, **Vulkan** is the C++ renderer
(`native/vulkan`), both in software (llvmpipe), as there is no graphics card here. "Written" means only that.

## In short

- `style: 'faceted'` makes any person of the library out of big flat triangles, in TypeScript and in C++, which make the
  same meshes to the last bit. All six people and both close-ups of the references are drawn beside them below.
- Each triangle is painted, not plain: a slope, fine streaks, often a crease along one side. No picture is loaded for it.
- It costs less to draw than today's look: forty people take 198 ms a frame where today's take 305, on this machine's
  processor. What it costs on a graphics card or a handheld nobody has measured.
- All 932 parts come out in it. Animals do not yet.
- The looks that exist have not changed (see "Today's looks").

## Ready to be looked at elsewhere

Not said yet for this round: the whole test suite is running over it.

## Notes of the session that watches this branch (on c58f39c), received 2026-12-26

A message could not be sent back from here, so the answer is this.

1. **White and blonde hair at night glow**: right, and changed. Today's look does the same under that lamp, which is strong and near;
   but this look is to hold by a fire. Seen in Vulkan (`11-vulkan-night.jpg`, now with the old man's head close by) and in three.js.
2. **The robe is too light and orange, its triangles too large**: both right, and changed. The colour was the robe's, chosen by me, and
   the light of the place the sheets are drawn in; its hue was the painting's, and it was nearly twice as strong. The size was the
   look's own; see "Length of the edges".
3. **Animals**: not begun, as before.
4. **Measured in software only**: yes.

## Its second and third note (on 9a58c57 and after), received 2026-12-26

These can not be answered from here either. The second one, with the owner's words, is kept in `REQUEST.md` as "Correction of 26 December".

1. **Size and shape of the triangles**: changed. Cloth and leather are first divided and then cut, and their sides made even. Half of the
   robe lies in triangles of 5.4 cm and less, nine tenths in ones of 7.5 and less (6.0 and 9.4 before); one part in fifteen of it is in triangles more than
   2.2 times as long as they are broad. There are no rows along the folds.
   **From which level it is coarser:** level 0 as said; level 1 is still within the 6 to 10 cm; levels 2 and 3 are coarser (table below).
2. **Tone between neighbours**: they always differ, a little warmer or colder too, and the light follows the smooth form more than the flat side,
   so the large form holds. Measured beside the paintings below.
3. **Inside a triangle**: a slope, streaks and a crease, worked out in the shader from one number of the triangle's. It belongs to the body, is
   never finer than two pixels, and is gone under 16 pixels. On skin half as much.
4. **The dark ragged marks on the robe in 02**: shadow. The sash and the pleats stand off by a centimetre, and by a low light the shadow
   map tore their shadow into rags. What stands off less than 2.5 cm throws none now, in both renderers.
5. **Animals**: still open.
6. **`discard`**: no shader of this look has one, nor has any other of this library's or the shared ones it draws with; looked for in the compiled code, and a
   test now holds it for this look. The shadows are drawn with no pixel shader at all. Nothing in this look has holes: glass is drawn after the rest, by the same shader.

**One fault of my own on the way:** the first state with smaller triangles (5bc392b) lost small things that lie on cloth, belt tabs, tassels,
patches, a dog's lead. The check that counts parts did not see it, since something of each was left. It is mended (2b7cdd8): over all 244 figures the open surface of 9,527
meshes was compared with that of 9a58c57; 46 have less than 0.6 of it, and three quarters of those had hardly showed before (less than 30 cm²). Six of the 46 were looked at
side by side and found right; the largest, a tie-dyed shirt, is nearer to its own pattern now than it was.

### The six sheets, measured

`scripts/dev/paint-measure.py`, both halves at 1,200 pixels high. Light, grain and step are of 255: grain is the spread in 5 × 5 pixels once a blur is taken
away, step the median between one patch and the next. "Edge" is the mean of a triangle's three sides on the cloth named, in cm: half of its surface
is in smaller ones, nine tenths in smaller ones than the second number.

| Sheet | Cloth | Edge | Painting: light / grain / step | Library: light / grain / step |
|---|---|---|---|---|
| 02 | robe, front | 5.4 / 7.5 | 19.0 / 2.7 / 6.4 | 27.5 / 2.8 / 8.8 |
| 03 | robe, side and back | 5.4 / 7.5 | 17.4 / 2.2 / 5.4 | 18.0 / 2.1 / 7.0 |
| 04 | coat | 5.7 / 8.1 | 15.6 / 3.7 / 5.5 | 14.8 / 2.5 / 6.3 |
| 05 | coat, by day | 5.7 / 8.1 | 41.3 / 6.2 / 17.4 | 35.7 / 3.9 / 17.3 |
| 06 | red robe | 5.7 / 7.9 | 41.9 / 4.6 / 13.2 | 32.9 / 3.0 / 11.2 |
| 07 | apron and skirt | 5.8 / 8.2 | 36.5 / 5.2 / 10.3 | 39.1 / 3.2 / 8.4 |

Over a whole sheet, with sky and ground, the grain is 1.7, 1.7, 1.6, 4.2, 4.1 and 4.0 for sheets 02 to 07, where the paintings have 1.5, 1.7, 1.7, 4.9, 3.3 and 5.3.
Before this round it was 0.6 to 0.9.

**Where it still falls short:** by day the paintings have about half as much grain again on cloth as this look. Part of theirs is the tooth of the paper, over everything alike, and
that would have to be a filter over the picture, which is ruled out. And the painter's smallest triangles, in the folds of the leather, are
smaller than any here.

## Pictures (`results/`)

| Picture | What it is | Drawn with |
|---|---|---|
| `01-first-picture.jpg` | the first one, of the first day, kept as it was | three.js |
| `02-woman-front.jpg`, `03-woman-side-and-back.jpg` | references 1 and 2, by firelight | three.js |
| `04-man-front.jpg`, `05-man-cutting.jpg` | references 3 and 4, by firelight and by day, the sword in mid-cut | three.js |
| `06-old-man.jpg`, `07-heavy-set-woman.jpg` | references 5 and 6, by day | three.js |
| `02-…-near.jpg` to `07-…-near.jpg` | a piece a quarter of the picture broad out of each of these, both halves at one scale, three times enlarged | three.js |
| `08-face.jpg`, `09-face-to-face.jpg` | the two close-ups | three.js |
| `10-vulkan-day.jpg`, `11-vulkan-night.jpg` | the four people, by the sun, and at midnight by one lamp, with the old man's head close by it | Vulkan |
| `12-vulkan-faces.jpg` | the woman's face and the man's, close, and the heavy-set woman laughing | Vulkan |
| `13-vulkan-levels.jpg` | both at levels 0, 1, 2 and 3, all at the size of level 0 | Vulkan |
| `14-vulkan-moving.jpg` | four moments of a run, three of a stroke with the sword | Vulkan |
| `15-vulkan-crowd.jpg` | forty of the preset Knight | Vulkan |
| `16-parts.jpg` | one of the 22 sheets every part was looked at on | three.js |
| `17-faces-that-move.jpg` | rage, laughter, a shout, tears, no expression, a smile | three.js |

In 02 to 09 the reference is on the left and the library on the right. All but the first were drawn anew on 2026-12-26 with the painted triangles.

## How it is chosen

`style: 'faceted'`, a fifth name beside the four stops of the dial. Any one part of a style (`shape`, `surface`, `lines`,
`motion`) can be `2` in place of a number from 0 to 1, which is the faceted answer for that part alone.

## What is done, and what has been seen

| Part of the work | State | Seen with |
|---|---|---|
| Body, with a person's proportions | done | three.js, Vulkan |
| Face in planes, eyes that glow where they are light | done | three.js, Vulkan |
| Hair and beards as shards, a bun, a braid, loose wisps | done | three.js, Vulkan |
| Clothes and gear; studs and buckles a few triangles each; seams and stitches left out | done | three.js; Vulkan for the people of the references and the Knight |
| All 932 parts of the 24 slots | done: dressed on 244 figures, none missing or broken (`scripts/dev/facets.ts`), and all the figures looked at with the smaller triangles, those numbered 192 to 239 after the last change, of the others only details. What another garment covered on its figure was measured and not seen | three.js |
| Things in the hand | done | three.js: ten of the 552 (sword, lantern, book, lute, axe, shield, rifle, basket, broom, flame). Vulkan: a sword. The others were made, none came out empty, and not looked at |
| Movement: no tone changes, no joint tears | done | three.js: a run, a stroke, sitting, crouching. Vulkan: a run, a stroke. The other clips are the same clips on the same bones and were not looked at in this look |
| Faces that move | done | three.js: five expressions. Vulkan: laughter |
| Wear levels | done | three.js: ragged and torn clothes. Not in Vulkan |
| Levels 0 to 3 | done; the change from one to the next was looked at side by side, not in a running game | three.js, Vulkan |
| Sun with its shadow, lamps at night | done. What a triangle gives back of a lamp is held past half of what the picture shows, so white hair is white and does not glow | three.js, Vulkan |
| A warm fire with a weak cold light against it | done | three.js. In Vulkan only one lamp and the night sky were tried |
| Glass | done | three.js: visors, a glass bowl, wings. Vulkan: the Fairy's wings |
| Files (GLB) | done, the same from both languages | three.js: two people out of a file, walking. No file was opened in another program |
| First-person arms | done, the same from both languages | three.js: the Knight's and the man's. Not in Vulkan |
| The page (`/preview.html`) | offers the look with the other styles | three.js: one person, drawn there without an error. The page's own check finds no faults on any of its five screens |
| C++ twin | done; its meshes, files and packs are the same as Node's | by comparison: 109 lines of `facets`, 3,160 of `door` |
| The paint inside a triangle | done; no picture is loaded | three.js, Vulkan |
| Animals, dragons and the like | not begun; asked for in this look, they come out in a storybook's soft paint | |

## Numbers

### Triangles

The same configuration in the default look (`inked`) and in this one, as game builds, triangles / corners:

| | | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|---|
| Woman in a robe | inked | 89,105 / 55,793 | 7,965 / 6,042 | 4,974 / 4,140 | 2,482 / 2,417 |
| | faceted | 9,878 / 9,919 | 6,722 / 6,772 | 3,622 / 3,682 | 2,101 / 2,165 |
| | faceted, before | 10,078 / 10,113 | 6,618 / 6,660 | 3,452 / 3,507 | 1,890 / 1,950 |
| Man in leather | inked | 81,139 / 52,513 | 7,981 / 6,278 | 4,982 / 4,325 | 2,481 / 2,411 |
| | faceted | 12,365 / 12,404 | 7,279 / 7,348 | 3,973 / 4,112 | 2,158 / 2,232 |
| | faceted, before | 12,912 / 12,946 | 7,275 / 7,350 | 4,385 / 4,524 | 2,499 / 2,575 |
| Old man | inked | 97,933 / 62,251 | 7,980 / 6,140 | 4,974 / 4,184 | 2,474 / 2,448 |
| | faceted | 9,583 / 9,610 | 6,344 / 6,376 | 3,159 / 3,194 | 1,906 / 1,940 |
| | faceted, before | 9,612 / 9,641 | 6,177 / 6,206 | 2,924 / 2,954 | 1,568 / 1,604 |
| Heavy-set woman | inked | 91,911 / 58,560 | 7,983 / 6,139 | 4,979 / 4,171 | 2,474 / 2,361 |
| | faceted | 11,626 / 11,674 | 7,934 / 7,994 | 4,130 / 4,196 | 2,434 / 2,500 |
| | faceted, before | 11,692 / 11,736 | 7,671 / 7,725 | 3,794 / 3,859 | 2,099 / 2,164 |
| Knight (full armour) | inked | 72,044 / 50,175 | 7,991 / 7,491 | 4,994 / 5,273 | 2,500 / 3,124 |
| | faceted | 21,116 / 21,207 | 7,118 / 7,227 | 4,391 / 4,562 | 3,486 / 3,655 |
| | faceted, before | 21,827 / 21,901 | 7,186 / 7,301 | 4,337 / 4,505 | 3,405 / 3,577 |

"Before" is 9a58c57, with the larger and plain triangles. The cloth has more of them now, and what another garment covers has none,
so a whole person has as many as before.

So level 0 has a tenth to a third of the triangles, and levels 1 and 2 have 1 to 37 in a hundred fewer. At level 3, the crowd's,
people in cloth and leather have 2 to 23 in a hundred fewer, and someone in full armour two fifths more: with only 2,500 the
knight's helmet was gone, so this look may have 3,500 there. Levels 1 and 2 have today's budgets, 8,000 and 5,000.

An atlas is 2,048, 1,024, 512 and 256 pixels wide at the four levels of today's look, and 4 pixels in this one.

### Length of the edges

On the full build, by surface: half of it lies in triangles with shorter edges than the first number, nine tenths in ones with
shorter edges than the second (the mean of a triangle's three).

| | Half | Nine tenths |
|---|---|---|
| Robe | 5.4 cm | 7.5 cm |
| Old man's robe | 5.7 | 7.9 |
| Heavy-set woman's shirt | 5.2 | 7.3 |
| Her apron and skirt | 5.8 | 8.2 |
| Man's coat | 5.7 | 8.1 |
| His trousers | 7.0 | 9.8 |
| Knight's cape | 7.2 | 9.3 |
| Knight's breastplate and arms | 4.5 | 5.9 |
| Bare skin of the woman | 7.0 | 10.5 |
| Hair | 2.8 | 3.9 |
| Boots | 2.5 to 3.1 | 3.4 to 5.0 |

Asked for were 6 to 10 on body and clothes, nearer 6, and 2 to 3 on the face, where half is in triangles of 2.2. On broad cloth 3 to 7 parts in a hundred
lie in triangles more than 2.2 times as long as they are broad; on narrow things (a trim, a sash) and on skin it is a fifth to a third.

At the levels of a game build, everything but the head, half / nine tenths in cm:

| | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|
| Woman in a robe | 5.1 / 8.0 | 6.2 / 10.3 | 8.8 / 15.7 | 12.6 / 19.8 |
| Man in leather | 5.3 / 8.4 | 6.7 / 10.6 | 9.4 / 15.7 | 13.6 / 20.7 |
| Old man | 5.6 / 8.5 | 6.9 / 11.0 | 9.6 / 15.5 | 13.1 / 22.4 |
| Heavy-set woman | 5.1 / 8.1 | 6.3 / 10.2 | 8.8 / 15.0 | 12.0 / 20.4 |

### Time

Vulkan on the processor (llvmpipe, 4 cores), 1280 × 720, quality `medium`, nothing else running; three runs each of ten
frames, the middle one. The empty scene, with its sky, ground and finish, takes 59 ms of each. "Before" is again 9a58c57.

| | Inked | Faceted, before | Faceted |
|---|---|---|---|
| The woman, whole, level 1 | 90.5 ms | 79.7 ms | 82.0 ms |
| Her face filling the picture, level 1 | 87.3 ms | 78.0 ms | 78.7 ms |
| 40 Knights (30 in view), level 2 | 305.2 ms | 189.2 ms | 198.5 ms |
| 40 Knights (30 in view), level 3 | 221.4 ms | 171.8 ms | 177.8 ms |

So the paint costs 1 to 5 in a hundred of a frame here, and the look is still well under today's.

The woman at level 1 takes 0.7 MB for her meshes and next to nothing for pictures, where today's takes 0.6 MB and 5.3 MB.

A processor that draws in software is not a graphics card: these numbers say which way it goes, not how far. **Nobody has
measured it on a graphics card or on a handheld.**

At `medium` today's look does not get level 0 however near somebody is, for the size of its picture; this one does.

## Today's looks

They are the same as at the commit this branch started from. The fingerprints of props, animals, people by chance and parts,
and the digest of whole figures, have been compared and not one line differs (3,087 lines). The C++ library was compared with Node area by area
(`npm run native`): every area says the same, `deep` too (every garment in every state, 8,519 lines).
The type checker is clean and the whole test suite passes (59 files, 1,096 tests).

## Known weak spots

- **Against the references**: the robe's lit side is still lighter than the painting's (27 of 255 where it has 19); less grain by day (above); the man's coat has a smooth
  collar that stands, where his folds open, and fewer studs; the heavy-set woman is slimmer than the one painted, and the
  man's stubble is a tone of the skin, not hair.
- The end of the robe's sash is as long and broad as in the reference. In a run it spreads with the skirt it lies on.
- The man's coat (`asymcoat`) shows a line of skin above the belt, and the buttons of a shirt stand through the bib of `smithapron`
  like studs. Both are so in today's look as well; in this one, at levels 2 and 3, the line is a little wider.
- At level 3, close up, hands are few shards, a buckle floats, there is a gap at the robe's left shoulder, and slivers of skin can come
  through cloth. It is made for a crowd.
- The end of a sleeve lies on the back as a piece of its own, a seam in today's look; running, seen close, its edge stands off a little.

## Animals and monsters: what they would take

Not begun. People with horns, tails, wings or claws are people here and come out in the look already. What is in
`src/animals` (the horse, the dog, the griffin, the dragon) would take:

1. **The cut**, which can be used as it is: an animal's skin is a fine mesh with bone weights, as a person's is. It needs
   a table of edge lengths of its own, in shares of the animal's size, since a mouse and an elephant are both modelled one unit big.
2. **The colours**: a coat is a function that gives the colour of any place (`paint`), so a triangle can ask for its own
   and the painted picture falls away. Spots and stripes smaller than a triangle would need an edge led along them.
3. **Fur, manes and feathers**: locks are many thin pieces. As with hair they want to be few and broad, which has to be
   drawn at the source (`k.lock`, `k.shag`), by plan of body. This is most of the work.
4. **Heads**: what `facePlan` does for a person's lids and lips, for a muzzle and for a beak.
5. The game build and the C++ twin of all that. The shaders are there.

## Open

- To be measured on a graphics card and on a handheld, and looked at there in motion.
- Animals, as above.
- `main` has gone on by five commits since this branch started, and none of them is in it. Tried out without merging, four files
  clash: `native/vulkan/flexoid_view.cpp`, `native/vulkan/shaders.mjs`, `scripts/native.ts`, `tests/shared.test.ts`. One of
  the five (3d4f9d5) lets a game paint what burns, freezes or eats a figure; `facet.vert` and `facet.frag` need the same then.
- The name `faceted` is this library's now; the other three libraries need the same one.
