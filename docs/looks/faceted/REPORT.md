# The faceted look: where it stands

Branch: `look/faceted`. Nothing of it is on `main`.

What was asked for is in `REQUEST.md`; what the look needs from files the libraries share is in `SHARED.md`. "Seen" means a
picture was drawn and looked at, and names the renderer: **three.js** is WebGL in Chromium, **Vulkan** is the C++ renderer
(`native/vulkan`), both in software (llvmpipe), as there is no graphics card here. "Written" means only that.

## In short

- `style: 'faceted'` makes any person of the library out of big flat triangles, in TypeScript and in C++, which make the
  same meshes to the last bit. All six people and both close-ups of the references are drawn beside them below.
- Each triangle is painted, not plain: a slope, soft blots with fine short dabs in them, often a crease along one side. No picture is loaded for it.
- Cloth that hangs falls in folds: skirts, the tails of coats, wide sleeves, capes.
- It costs less to draw than today's look: forty people take 199 ms a frame where today's take 311, on this machine's
  processor. What it costs on a graphics card or a handheld nobody has measured.
- All 932 parts come out in it. Animals do not yet.
- The looks that exist have not changed (see "Today's looks").

## Ready to be looked at elsewhere

Not said yet for this round: the whole test suite is running over it. b8280b6, the state before it, passed the whole suite (59 files) and may be tried on a real card and a handheld meanwhile.

## Its fifth note (on b8280b6), received 2026-12-26

The newest first; like the others it can not be answered from here. What it asks for is added to `REQUEST.md`.

1. **Cloth hangs in folds**: done, in shape, for all of it at once: `skirt`, `cloak` and the sleeves that stand off the arm have them (`src/parts/folds.ts`), so every skirt, robe, coat tail,
   cape and wide sleeve of the library does, and no garment was written anew. A fold is 6 to 10 cm broad, up to 4 cm deep, deeper towards the hem, with a broad flank and a steep one, no two alike. Its hollow is painted darker as well,
   for by a light from the front the shape alone does not show. In a fold a triangle is cut to 3.4 cm across and may be 2.2 times as long down it. A sleeve has its folds where it stands off, which on a robe is from the elbow.
   What is stiff, of metal, or in the short knife pleats of a kilt has none.
   Seen in three.js: the six sheets, and from the front or the back a robe, a kimono, a houppelande, a kaftan, an evening gown, a toga, a kilt, a prairie dress, a judge's robe, a long skirt under an apron, a pleated gown, seven capes; running, walking and sitting. In Vulkan: the four people and a run.
2. **Less chance**: a triangle of cloth has from 0.7 to 1.45 times its colour, one of leather from 0.63 to 1.6 (0.53 to 1.9 and 0.4 to 2.5 before). By day it did not go flat: the coat of sheet 05 has a step of 16.6 where the painting has 17.4; the folds do
   now what chance did.
3. **What is not cloth**: a blade is a row of triangles of 3.5 to 4 cm, light and dark by turns (28 triangles before, 310 now); a shield has bigger ones, by its breadth. Straps and belts are rows of small ones too. Hair is cut narrower, and longer down the lock.
   A face has a step of its own, 0.82 to 1.22 (cloth 0.7 to 1.45), in triangles of 2.2 cm. All have the paint; "Length of the edges" and `SHARED.md` have the numbers.
4. **Small things**: glowing eyes are amber and no longer white, and the lids near them take a little of their colour. The stage of sheets 02 to 04, 08 and 09 is blue and dark away from the fire, and the fire is stronger near it.
5. **Animals**: not begun. This report will say so when they are.

**Found on the way, and mended:** the lining of a cape came through it here and there, in this look only and before this round too; shards of skin showed at the armpit of a robe when the arm moved; and the drawn seams and
pleats of some twenty-five garments, which have ink of another colour or name than the rest, were still drawn as lines. They are left out now like all others, and eyes, slits and holes of the same black stay.
**Not mended:** sitting, two patches of the robe as big as a coin come through the end of its sash.

**What it costs beside b8280b6**: 10 to 22 in a hundred more triangles at level 0, 5 fewer to 15 more at level 1, 7 fewer to 14 more at level 2, 11 fewer to 22 more at level 3. In time nothing that can be told from the noise: in shares
of what today's look takes in the same run, the woman 0.88 (0.88 before), her face 0.91 (0.90), forty Knights 0.64 at level 2 (0.63) and 0.77 at level 3 (0.78).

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
3. **Inside a triangle** (as it was then; see the fourth note): a slope, streaks and a crease, worked out in the shader from one number of the triangle's. It belongs to the body, is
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

## Its fourth note (on eaf2824), received 2026-12-26

Not to be answered from here either. What it says of the streaks is added to `REQUEST.md`.

(The numbers are of b8280b6; what changed since is above.)

1. **Streaks like wood grain**: gone. Inside a triangle there are now blots of about 2 cm and in them dabs of 3 mm by 8, each beginning and ending inside the
   triangle and thinned or bent by the blot it lies in: about fourteen across a triangle of the robe and six along it, where the streaks went from side to side. They are about half as strong as those were. The slope and
   the crease are stronger than they were and carry the triangle. Dabs that would be finer than two pixels go.
2. **Lightness between neighbours by day**: on cloth a triangle has from 0.53 to 1.9 times its colour, on leather from 0.4 to 2.5 (0.62 to 1.38 and 0.58 to 1.42 before); each is
   turned to the light a little by chance, and follows the smooth form less (0.6 for 0.8). **The tilt is small on purpose.** Twice as much looked right by day and wrong by the low fire,
   where one triangle was lit and the next black, like camouflage; the tone does the same work in any light.
3. **The sash**: cut and toned as the robe is. Its band and its hanging ends lie half in triangles of 3.5 cm and less, nine tenths in ones of 4.4 and less. It is a rule for everything
   between 3.5 cm and a panel in breadth, so trims, hems and broad belts have it too.
4. **The light of 02 and 03**: the fire is near the ground on the left now, strongest there and falling off upwards, it throws a shadow, and little light comes from the front.
   Sheets 04, 08 and 09 are lit by the same fire. This is `demo/stage.ts` and no part of the library.
   In reference 3 the fire is on the right; sheet 04 still has it on the left.
5. **Animals**: still open.

**What a person cost at b8280b6 beside 9a58c57**: in triangles, for the four in cloth and leather up to 6 in a hundred more at level 0, 4 fewer to 8 more at level 1, 12 fewer to 23 more at levels 2 and 3;
for the Knight within 2 in a hundred at every level ("Triangles", below). In time, in the software renderer: the woman 78.8 ms a frame for 79.7, her face 78.3 for 78.0, forty Knights 193.5 for 189.2
at level 2 and 171.1 for 171.8 at level 3. So the paint and the smaller triangles cost at most 2 in a hundred of a frame here, and today's look took 90.0, 86.8, 308.7 and 219.3.

**Found on the way:** the line of skin above the belt of the man's coat came from `longCoat`, on which 23 coats are cut: the body ended where the skirt began. In this look the body goes on 3 cm inside the skirt, and the line is
gone; in today's looks it is as it was. And a test of mine measured the shirt behind the apron against the apron's lining, where nobody sees it; it goes by the outer face now and still fails on 9a58c57, for which it was written.

### The six sheets, measured

`scripts/dev/paint-measure.py`, both halves at 1,200 pixels high. Light, grain and step are of 255: grain is the spread in 5 × 5 pixels once a blur is taken
away, step the median between one patch and the next. "Edge" is the mean of a triangle's three sides on the cloth named, in cm: half of its surface
is in smaller ones, nine tenths in smaller ones than the second number.

| Sheet | Cloth | Edge | Painting: light / grain / step | Library: light / grain / step |
|---|---|---|---|---|
| 02 | robe, front | 4.6 / 6.5 | 19.0 / 2.7 / 6.4 | 14.4 / 2.7 / 8.7 |
| 03 | robe, side and back | 4.6 / 6.5 | 17.4 / 2.2 / 5.4 | 12.0 / 2.2 / 6.9 |
| 04 | coat | 5.0 / 7.0 | 15.6 / 3.7 / 5.5 | 8.9 / 2.1 / 5.3 |
| 05 | coat, by day | 5.0 / 7.0 | 41.3 / 6.2 / 17.4 | 35.0 / 3.8 / 16.6 |
| 06 | red robe | 4.9 / 7.0 | 41.9 / 4.6 / 13.2 | 29.7 / 3.2 / 12.7 |
| 07 | apron and skirt | 4.9 / 6.7 | 36.5 / 5.2 / 10.3 | 34.5 / 3.9 / 11.5 |

Over a whole sheet, with sky and ground, the grain is 1.5, 1.5, 1.4, 3.7, 3.7 and 3.8 for sheets 02 to 07, where the paintings have 1.5, 1.6, 1.7, 4.9, 3.3 and 5.3.
With the plain triangles it was 0.6 to 0.9. The light of 02 is 15.9 over the whole sheet, where the painting has 16.7; on the cloth away from the fire this look is
darker than the paintings now, by a quarter on the robe and by two fifths on the coat. That is the light of the stage, not the colour of the cloth: by day the coat has 35 where the painting has 41.

**Where it still falls short:** by day the paintings have half as much grain again on cloth as this look; it was not aimed at, since the fourth note asks for paint and not for that number. Part of theirs is the tooth of the paper, over everything alike, and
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
| All 932 parts of the 24 slots | done: dressed on 244 figures, none missing or broken (`scripts/dev/facets.ts`), and all the figures looked at with the folds, from the front and from behind. What another garment covered on its figure was measured and not seen | three.js |
| Things in the hand | done | three.js: ten of the 552 (sword, lantern, book, lute, axe, shield, rifle, basket, broom, flame), and since they are cut finer again a sword, a greatsword, a shield and a lantern. Vulkan: a sword. The others were made, none came out empty, and not looked at |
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
| C++ twin | done; its meshes, files and packs are the same as Node's | by comparison: 110 lines of `facets`, 3,160 of `door` |
| The paint inside a triangle | done; no picture is loaded | three.js, Vulkan |
| Animals, dragons and the like | not begun; asked for in this look, they come out in a storybook's soft paint | |

## Numbers

### Triangles

The same configuration in the default look (`inked`) and in this one, as game builds, triangles / corners:

| | | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|---|
| Woman in a robe | inked | 89,105 / 55,793 | 7,965 / 6,042 | 4,974 / 4,140 | 2,482 / 2,417 |
| | faceted | 11,782 / 11,829 | 7,954 / 8,015 | 4,113 / 4,178 | 2,231 / 2,301 |
| | faceted, before | 10,535 / 10,586 | 7,099 / 7,155 | 3,748 / 3,816 | 2,143 / 2,211 |
| Man in leather | inked | 81,139 / 52,513 | 7,981 / 6,278 | 4,982 / 4,325 | 2,481 / 2,411 |
| | faceted | 14,296 / 14,333 | 7,393 / 7,465 | 4,530 / 4,663 | 2,458 / 2,527 |
| | faceted, before | 12,933 / 12,971 | 7,521 / 7,592 | 4,017 / 4,161 | 2,205 / 2,276 |
| Old man | inked | 97,933 / 62,251 | 7,980 / 6,140 | 4,974 / 4,184 | 2,474 / 2,448 |
| | faceted | 11,227 / 11,271 | 7,672 / 7,719 | 3,701 / 3,740 | 2,100 / 2,142 |
| | faceted, before | 10,172 / 10,206 | 6,694 / 6,739 | 3,259 / 3,299 | 1,935 / 1,975 |
| Heavy-set woman | inked | 91,911 / 58,560 | 7,983 / 6,139 | 4,979 / 4,171 | 2,474 / 2,361 |
| | faceted | 15,047 / 15,095 | 7,003 / 7,063 | 4,787 / 4,858 | 3,012 / 3,087 |
| | faceted, before | 12,380 / 12,424 | 7,352 / 7,408 | 4,232 / 4,299 | 2,466 / 2,536 |
| Knight (full armour) | inked | 72,044 / 50,175 | 7,991 / 7,491 | 4,994 / 5,273 | 2,500 / 3,124 |
| | faceted | 23,677 / 23,806 | 7,188 / 7,332 | 4,079 / 4,268 | 2,971 / 3,152 |
| | faceted, before | 21,423 / 21,516 | 7,141 / 7,256 | 4,371 / 4,544 | 3,341 / 3,511 |

"Before" is b8280b6, without the folds.

So level 0 has a tenth to a third of the triangles, and levels 1 and 2 have up to 26 in a hundred fewer. At level 3, the crowd's,
the first three have 1 to 15 in a hundred fewer, and the heavy-set woman and someone in full armour a fifth more: with only 2,500 the
knight's helmet was gone, so this look may have 3,500 there. Levels 1 and 2 have today's budgets, 8,000 and 5,000.

An atlas is 2,048, 1,024, 512 and 256 pixels wide at the four levels of today's look, and 4 pixels in this one.

### Length of the edges

On the full build, by surface: half of it lies in triangles with shorter edges than the first number, nine tenths in ones with
shorter edges than the second (the mean of a triangle's three).

| | Half | Nine tenths |
|---|---|---|
| Robe | 4.6 cm | 6.5 cm |
| Old man's robe | 4.9 | 7.0 |
| Heavy-set woman's shirt | 5.2 | 7.1 |
| Her apron and skirt | 4.9 | 6.7 |
| Man's coat | 5.0 | 7.0 |
| His trousers | 6.9 | 9.7 |
| Knight's cape | 5.5 | 7.0 |
| Sash of the robe | 3.8 | 5.5 |
| Trims | 2.4 to 4.2 | 3.3 to 6.2 |
| Knight's breastplate and arms | 4.3 | 5.6 |
| Bare skin of the woman | 7.0 | 10.2 |
| Hair | 2.8 | 3.9 |
| Boots | 2.2 to 3.7 | 3.0 to 5.4 |
| Belts and straps | 2.4 to 3.3 | 3.7 to 4.4 |
| Blade of the greatsword | 3.9 | 4.7 |

Asked for were 6 to 10 on body and clothes, nearer 6, and 2 to 3 on the face, where half is in triangles of 2.2; in folds 2 to 4 across, and long. The robe is under 6
as a whole for that reason: above the belt it is as it was. On cloth that lies on the body about a tenth is in triangles more than 2.2 times as long as they are broad; on cloth that hangs, a third, down the folds, and in a cape half.

At the levels of a game build, everything but the head, half / nine tenths in cm:

| | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|
| Woman in a robe | 4.5 / 7.4 | 5.5 / 9.6 | 7.5 / 13.4 | 10.6 / 20.2 |
| Man in leather | 4.6 / 7.8 | 6.1 / 11.0 | 8.3 / 15.0 | 11.8 / 21.2 |
| Old man | 5.0 / 8.0 | 6.0 / 9.9 | 8.1 / 13.6 | 11.5 / 21.3 |
| Heavy-set woman | 4.6 / 7.2 | 6.8 / 11.2 | 8.0 / 13.6 | 10.4 / 17.7 |

### Time

Vulkan on the processor (llvmpipe, 4 cores), 1280 × 720, quality `medium`, nothing else running; three runs each of ten
frames, the middle one. The empty scene, with its sky, ground and finish, took 60 ms of each this time and 56 when b8280b6 was measured, so the machine was slower by some:
the last two columns say it in shares of today's look in the same run.

| | Inked | Faceted | Share | At b8280b6 |
|---|---|---|---|---|
| The woman, whole, level 1 | 94.5 ms | 82.8 ms | 0.88 | 0.88 |
| Her face filling the picture, level 1 | 88.5 ms | 80.1 ms | 0.91 | 0.90 |
| 40 Knights (30 in view), level 2 | 310.6 ms | 199.4 ms | 0.64 | 0.63 |
| 40 Knights (30 in view), level 3 | 224.9 ms | 173.7 ms | 0.77 | 0.78 |

A round just before it, while the machine was still busy, came out up to 4 in a hundred higher for both looks, with the same shares within 0.04.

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

- **Against the references**: by firelight the cloth is darker than the painting's away from the fire (14 of 255 where the robe has 19) and its triangles differ a little more (step 8.7 where it has 6.4); less grain by day (above); the man's coat has a smooth
  collar that stands, where his folds open, and fewer studs; the heavy-set woman is slimmer than the one painted, and the
  man's stubble is a tone of the skin, not hair.
- The end of the robe's sash is as long and broad as in the reference. In a run it spreads with the skirt it lies on; sitting, two small patches of the skirt come through it.
- The buttons of a shirt stand through the bib of `smithapron` like studs, in today's look as well.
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
