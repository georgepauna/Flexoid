# The faceted look: where it stands

Branch: `look/faceted`. Nothing of it is on `main`.

What was asked for is in `REQUEST.md`; what the look needs from files the libraries share is in `SHARED.md`. "Seen" means a
picture was drawn and looked at, and names the renderer: **three.js** is WebGL in Chromium, **Vulkan** is the C++ renderer
(`native/vulkan`), both in software (llvmpipe), as there is no graphics card here. "Written" means only that.

## In short

- `style: 'faceted'` makes any person of the library out of big flat triangles, in TypeScript and in C++, which make the
  same meshes to the last bit. All six people and both close-ups of the references are drawn beside them below.
- It costs less to draw than today's look: forty people take 189 ms a frame where today's take 309, on this machine's
  processor. What it costs on a graphics card or a handheld nobody has measured.
- All 932 parts come out in it. Animals do not yet.
- The looks that exist have not changed (see "Today's looks").

## Ready to be looked at elsewhere

Not said yet: the whole test suite is running over the last changes.

## Notes of the session that watches this branch (on c58f39c), received 2026-12-26

A message could not be sent back from here, so the answer is this.

1. **White and blonde hair at night glow**: right, and changed. Today's look does the same under that lamp, which is strong and near;
   but this look is to hold by a fire. Seen in Vulkan (`11-vulkan-night.jpg`, now with the old man's head close by) and in three.js.
2. **The robe is too light and orange, its triangles too large**: both right, and changed. The colour was the robe's, chosen by me, and
   the light of the place the sheets are drawn in; its hue was the painting's, and it was nearly twice as strong. The size was the
   look's own; see "Length of the edges".
3. **Animals**: not begun, as before.
4. **Measured in software only**: yes.

## Pictures (`results/`)

| Picture | What it is | Drawn with |
|---|---|---|
| `01-first-picture.jpg` | the first one, of the first day, kept as it was | three.js |
| `02-woman-front.jpg`, `03-woman-side-and-back.jpg` | references 1 and 2, by firelight | three.js |
| `04-man-front.jpg`, `05-man-cutting.jpg` | references 3 and 4, by firelight and by day, the sword in mid-cut | three.js |
| `06-old-man.jpg`, `07-heavy-set-woman.jpg` | references 5 and 6, by day | three.js |
| `08-face.jpg`, `09-face-to-face.jpg` | the two close-ups | three.js |
| `10-vulkan-day.jpg`, `11-vulkan-night.jpg` | the four people, by the sun, and at midnight by one lamp, with the old man's head close by it | Vulkan |
| `12-vulkan-faces.jpg` | the woman's face and the man's, close, and the heavy-set woman laughing | Vulkan |
| `13-vulkan-levels.jpg` | both at levels 0, 1, 2 and 3, all at the size of level 0 | Vulkan |
| `14-vulkan-moving.jpg` | four moments of a run, three of a stroke with the sword | Vulkan |
| `15-vulkan-crowd.jpg` | forty of the preset Knight | Vulkan |
| `16-parts.jpg` | one of the 22 sheets every part was looked at on | three.js |
| `17-faces-that-move.jpg` | rage, laughter, a shout, tears, no expression, a smile | three.js |

In 02 to 09 the reference is on the left and the library on the right.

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
| All 932 parts of the 24 slots | done: dressed on 244 figures, none missing or broken (`scripts/dev/facets.ts`), and all the figures looked at. What another garment covered on its figure was measured and not seen | three.js |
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
| Faint grain on the triangles | left out. Nothing seen so far needed it, and it would bring a picture back | |
| Animals, dragons and the like | not begun; asked for in this look, they come out in a storybook's soft paint | |

## Numbers

### Triangles

The same configuration in the default look (`inked`) and in this one, as game builds, triangles / corners:

| | | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|---|
| Woman in a robe | inked | 89,105 / 55,793 | 7,965 / 6,042 | 4,974 / 4,140 | 2,482 / 2,417 |
| | faceted | 10,078 / 10,113 | 6,618 / 6,660 | 3,452 / 3,507 | 1,890 / 1,950 |
| Man in leather | inked | 81,139 / 52,513 | 7,981 / 6,278 | 4,982 / 4,325 | 2,481 / 2,411 |
| | faceted | 12,912 / 12,946 | 7,275 / 7,350 | 4,385 / 4,524 | 2,499 / 2,575 |
| Old man | inked | 97,933 / 62,251 | 7,980 / 6,140 | 4,974 / 4,184 | 2,474 / 2,448 |
| | faceted | 9,612 / 9,641 | 6,177 / 6,206 | 2,924 / 2,954 | 1,568 / 1,604 |
| Heavy-set woman | inked | 91,911 / 58,560 | 7,983 / 6,139 | 4,979 / 4,171 | 2,474 / 2,361 |
| | faceted | 11,692 / 11,736 | 7,671 / 7,725 | 3,794 / 3,859 | 2,099 / 2,164 |
| Knight (full armour) | inked | 72,044 / 50,175 | 7,991 / 7,491 | 4,994 / 5,273 | 2,500 / 3,124 |
| | faceted | 21,827 / 21,901 | 7,186 / 7,301 | 4,337 / 4,505 | 3,405 / 3,577 |

So level 0 has a tenth to a third of the triangles, and levels 1 and 2 have 4 to 41 in a hundred fewer. At level 3, the crowd's,
someone in a robe or a skirt has fewer, the man in leather as many, and someone in full armour a third more: with only 2,500 the
knight's helmet was gone, so this look may have 3,500 there. Levels 1 and 2 have today's budgets, 8,000 and 5,000.

An atlas is 2,048, 1,024, 512 and 256 pixels wide at the four levels of today's look, and 4 pixels in this one.

### Length of the edges

On the full build, by surface: half of it lies in triangles with shorter edges than the first number, nine tenths in ones with
shorter edges than the second (the mean of a triangle's three).

| | Half | Nine tenths |
|---|---|---|
| Robe | 6.0 cm | 9.4 cm |
| Heavy-set woman's skirt | 6.8 | 10.0 |
| Man's coat | 6.1 | 9.6 |
| His trousers | 7.0 | 11.2 |
| Knight's cape | 7.4 | 9.3 |
| Knight's breastplate and arms | 4.5 | 6.1 |
| Bare skin of the woman | 7.0 | 10.2 |
| Hair | 2.8 | 3.9 |
| Boots | 3.6 | 5.5 |

Asked for were 6 to 10 on body and clothes, 2 to 3 on the face, where the mean is 2.1. Until 2026-12-26 cloth that hangs was drawn
out along its folds, and a tenth of the robe lay in triangles of 12 cm and more, which the mean of 6.9 given here did not say.

### Time

Vulkan on the processor (llvmpipe, 4 cores), 1280 × 720, quality `medium`, nothing else running; three runs each of ten
frames, the middle one. The empty scene, with its sky, ground and finish, takes 57 ms of each.

| | Inked | Faceted |
|---|---|---|
| The woman, whole, level 1 | 91.4 ms | 79.7 ms |
| Her face filling the picture, level 1 | 87.2 ms | 78.0 ms |
| 40 Knights (30 in view), level 2 | 309.4 ms | 189.2 ms |
| 40 Knights (30 in view), level 3 | 222.1 ms | 171.8 ms |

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

- **Against the references**: the robe's lit side is still somewhat stronger in colour than the painting's; the man's coat has a smooth
  collar that stands, where his folds open, and fewer studs; the heavy-set woman is slimmer than the one painted, and the
  man's stubble is a tone of the skin, not hair.
- The end of the robe's sash is as long and broad as in the reference. In a run it spreads with the skirt it lies on.
- The man's coat (`asymcoat`) shows a line of skin above the belt, and a shirt can come through the bib of `smithapron`. Both
  are so in today's look as well; in this one, at levels 2 and 3, the line is a little wider.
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
