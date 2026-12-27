# The faceted look: where it stands

On `main` since 2026-12-26, as an option: `style: 'faceted'`, and `Making::style` for things. Without it everything is as it was. It was made on the
branch `look/faceted`, which is ahead of `main` (next section); the commits and times in this report are those of the branch.

What was asked for is in `REQUEST.md`; what the look needs from files the libraries share is in `SHARED.md`. "Seen" means a
picture was drawn and looked at, and names the renderer: **three.js** is WebGL in Chromium, **Vulkan** is the C++ renderer
(`native/vulkan`), both in software (llvmpipe), as there is no graphics card here. "Written" means only that.

## Where this stands

*2026-12-27. The work is closed here as a milestone. Whoever takes it up needs this repository and nothing else: this section first, then `REQUEST.md` for what is wanted, `SHARED.md` for what a game does to get the look, and the rest of this report for why things are as they are.*

`main` (9f6ed60) has the look up to 8fea443. This branch has more, in this order: **68b133a** (long hair, dark cloth), **feb0eec** (report only), **685fa81** (plated hands), **df9925d** and **78a5404** (reports), **17e49af** (the merge with `main`), and what comes with this section: **a maker**, which makes a person who is changed without making again what is as it was. All of it is checked. Nothing half done lies on the branch, and there is no other branch with more.

### Done, and seen drawn or timed

- **The look itself**, for people and for things in their hands, in three.js and in C++ on Vulkan: the four people of the references in six sheets beside the paintings, by day, by firelight and at night, at all four levels, in motion, in a crowd. What was seen of each part, and with which renderer, is in the table under "What is done, and what has been seen".
- **Hair** from behind, all 40 cuts, the long ones mended; **dark cloth** with no black triangle in it; **plated hands** (68b133a and 685fa81, both in Vulkan as well).
- **The time to build a person**, down from 3 to 9 times today's: on a handheld levels 1 to 3 together take as long as today's look for the woman and 1.4 times for the Knight, a level alone still 1.9 and 2.6 times ("On a handheld"). The aim was 1.3.

### Done, and not seen or not timed

- **The maker** (below: "A person who is changed"). There is nothing to see, for its files are the very ones of a person made anew. It was timed here and not on a handheld. It is in `flexoid.h` since it landed (`Maker`, `Figure::change`, `View::change`; `docs/NATIVE.md`), and `make` uses it inside and is quicker with it by itself.
- **What drawing this look costs on a handheld** was measured on 2026-12-27: less than today's look ("What it costs to draw on a handheld"). The other times to draw on this page are of a processor, in software.
- **Hurt and bandaged people** (`patch`, from `main`): the man of sheet 04 badly hurt was drawn in Vulkan at level 1 beside himself in today's look, and his cuts lie in the same places and sit on the cloth. Bandages, burns, blood and the other levels were not looked at in this look.
- **In Vulkan not seen**: ragged and torn clothes in this look, the arms alone, most parts (they were seen in three.js), a fire with a cold light against it.
- **Not looked at in either**: most of the 552 things (made, none empty), most clips and expressions, a GLB opened in another program.

### Asked for and not begun

From the last order, which is for every look and not for this one alone:

1. **The quick change at a mirror.** There by now: the maker, the calls in `flexoid.h`, the change without a gap in `View` and `Figure`, and the program that goes through ten skins and sixteen cuts (`view --mirror`). Not there: colours within a frame, hair and face under 100 ms. What I found out for it, with a way to do it and where I doubt the 100 ms, is under "A person who is changed".
2. **Wear on a living figure** (the state of one piece or of all, a part's colour, one part for another). It is the same mechanism, and the maker does it already for the files. Not there: the calls and the demonstration (a torn shirt of mail, worn plate legs).
3. **`ROOM` 0.87 in place of 0.78, with its sheet** (day, firelight, light skin, the blue `#5a7387`). It was tried once in a throw-away build: by day the skirt comes to the middle tone of today's look (under "The middle tone"), and blue skin stays blue (hue 210, saturation 0.18, light 91 of 255; with 0.78 it is 208, 0.18, 85; in today's look 200, 0.14, 106). **Not looked at: firelight**, where 0.78 was set to agree with the painting. It changes every file of the look, so it should come in one step with chance by the name of a piece ("Two questions", (a)).
4. **Each level handed over when it is ready.** Not begun. The proposal is under "Level 1 alone", (a); the levels are made one after the other already, level 1 first.
5. **Neck and nape.** Not touched, by order: they wait until the mends of the bald head, the staff in a robe and the plaits, which are made elsewhere, are in `main`.

Older, and open: animals (`ANIMALS.md`; of them this look's own are patterns of fewer, bigger marks, and feathers and tufts that are fewer and broader), and what is under "Known weak spots".

### Traps

- **Two languages, one file.** Every rule is in `src/` and in `native/src/`, function for function, and must give the same bytes: the order of a sum and the place where a number is rounded to a float both count. After each change `npm run native -- facets`, before a push `parts people chance door` as well.
- **The files are the promise.** Today's looks must not change by a byte, and this one only on purpose. `scripts/dev/fingerprints.ts` run on `main` and on the branch with the same Node says so within some minutes. Take the sums of `main` *before* a change, and again after each merge.
- **A triangle speaks at its first corner**: colour, normal and paint are read there, for the whole of it. Whatever turns an index list round, sorts corners or welds them breaks it without an error, and only a picture shows it.
- **Chance goes by the number of a piece.** One piece more or less, a hairband say, and all pieces behind it are cut and toned otherwise. That is no fault, but it looks like one in a comparison.
- **Near the budget everything jumps.** The Knight has 9,514 triangles at level 1 where 8,000 are wanted; some triangles more on a glove cut his whole figure by a step more. Look at him after any change to the cut.
- **What a part reads of the outfit it must read through `Ctx`.** The maker keeps a piece for as long as nothing that was read has changed. A part that asked past `Ctx.reads` would be shown as it was before the change. `native/test/chain.cpp` finds that, by chance.
- **The style is named in two places**, for people and for things (`SHARED.md`). A misspelt one is drawn in ink without a word, and `view --style` is passed over when the file names a style.
- **`view` picks the level by distance**: `--levels 2 --level 2` shows level 2, `--levels 0,1,2,3 --level 2` perhaps not. It knows no `--help`, and writes a picture of that name.
- **Tried and wrong, not to be tried again:** folds in the mesh (they become stripes); a triangle turned by chance twice as far (camouflage by firelight); chance in the tone stronger than the fold; the flat side's normal alone.
- **`native/vulkan/flex`, `native/js` and `native/src/kept.h` are shared** with other libraries and are not changed here. What the look wants of them goes into `SHARED.md`; so far that is nothing.
- **The dev server serves old code now and then.** If a sheet does not show a change, start it anew before looking for the fault.

### What cost time

- **Checking, more than building.** On four cores the whole suite takes half an hour, the comparison of the languages (all areas but `deep`) twenty minutes and the fingerprints seven, and each step needs all three. Long runs belong in the background with a log; when the machine was restarted they were gone.
- **Agreeing with paintings.** Nine rounds of notes, most of them with the six sheets drawn anew. Folds were built twice (in the mesh, then in the tones), the triangles of cloth got their size three times. Measuring a sheet against its painting (`scripts/dev/paint-measure.py`) should have come first; before it, both sides argued by eye.
- **Writing it all twice**, and finding the one sum in another order when a line differs. It went quicker once C++ was written first and timed there, and TypeScript followed when the step was settled.
- **Times that go up and down by a tenth and more** on a shared machine. What helped: both builds in turn, one at a time, the middle or the best of five, and counts (allocations, rays, corners weighed), which do not go up and down.
- **Faults that were not where they seemed**: dark marks on a robe, "black triangles" on a hand that were the glove under the plates. Colouring the suspect bright green showed it in one picture.

## In short

- `style: 'faceted'` makes any person of the library out of big flat triangles, in TypeScript and in C++, which make the
  same meshes to the last bit. The four people of the references, in their six pictures and two close-ups, are drawn beside them below.
- Each triangle is painted, not plain: a slope, often a crease along one side, fine short dabs, and on cloth and leather a net of smaller triangles laid over it, which a pixel reads
  from one small picture that the code draws once for all.
- Cloth that hangs falls in folds, in the tones of even triangles: skirts, the tails of coats, wide sleeves, capes. A sash is wound and knotted. A blade is ground in a few long flat sides, each of one tone.
- It costs less to draw than today's look: forty people take 220 ms a frame where today's take 328, on this machine's
  processor. On a handheld's card it costs 4 to 8 % less than today's ("What it costs to draw on a handheld"). To make a person takes as long as in today's look to 1.4 times that, levels 1 to 3 together, on a handheld.
- All 932 parts come out in it. Animals do not yet.
- The looks that exist have not changed (see "Today's looks").

## The time to build a person

Asked for on 2026-12-26: a game builds people while it is played, and a handheld took 3.79 s for one person of this look at levels 1 to 3 where today's look takes 1.16 s (9.8 s against 1.9 s for four at once). The aim is
**1.3 times today's at the most**, for one and for four at once, at every level, with the same file coming out as now.

### Where it goes (5c43d4b, before anything is changed)

Timed here, in C++, on four cores of a processor, the middle one of three runs after one that is thrown away; from run to run it goes up and down by a tenth. These are not a handheld's times. Their shares are nearly what the handheld showed for the woman (3.3 times), so the parts below should be the parts there.

| `make`, in ms | Today's look | Faceted | Times |
|---|---|---|---|
| The woman of the sheets, levels 1 to 3 together | 970 | 3,180 | 3.3 |
| level 1 / 2 / 3 alone | 394 / 339 / 332 | 1,167 / 1,132 / 1,194 | 3.0 / 3.3 / 3.6 |
| four of her at once, levels 1 to 3 | 1,377 | 3,773 | 2.7 |
| four at once, level 1 / 2 / 3 alone | 566 / 384 / 322 | 1,272 / 1,369 / 1,203 | 2.2 / 3.6 / 3.7 |
| **The Knight, levels 1 to 3 together** | 1,160 | **10,063** | **8.7** |
| level 1 / 2 / 3 alone | 489 / 409 / 359 | 4,806 / 4,193 / 1,582 | 9.8 / 10.3 / 4.4 |
| four of him at once, levels 1 to 3 | 1,126 | 11,021 | 9.8 |
| Astronaut, Gambler, Monk, Ranger, Wizard, levels 1 to 3 | 1,237, 1,160, 886, 1,022, 1,275 | 5,197, 3,714, 4,356, 5,180, 5,132 | 4.2, 3.2, 4.9, 5.1, 4.0 |

So the woman is a mild case, and whoever has more on than a robe costs more.

Part by part, levels 1 to 3 together, in ms:

| | Woman, today | Woman, faceted | Knight, today | Knight, faceted | Said once a person, or once a level? |
|---|---|---|---|---|---|
| The body drawn | 124 | 580 | 78 | 414 | the same for every level of this look, and drawn anew for each |
| The garments drawn | 98 | 329 | 81 | 151 | the same |
| Shade where things touch, the face's shapes | 92 | 93 | 96 | 102 | the same |
| The face painted | 50 | 19 | 56 | 23 | by level: its picture has another size |
| What covers what: a grid of all triangles, and rays from every corner | 255 | 519 | 361 | 2,899 | the rays are the same; which thin things they pass over goes by level |
| Edges parted first (`split`) | – | 15 | – | 151 | the same |
| What goes under what; how big a triangle is to be where | – | 215 | – | 1,079 | mostly the same: rays again, and noise |
| **The cut, down to the size of level 0** | – | **982** | – | **3,454** | the same, but round narrow things |
| The cut, on from there to the level | – | 122 | – | 598 | each level's is the beginning of the next one's |
| The cut: corners made one, planes added up | – | 62 | – | 273 | the same |
| Edges turned, corners evened | – | 44 | – | 133 | by level |
| Tones, tucks, sums | – | 18 | – | 57 | by level |
| Today's thinning | 168 | – | 184 | – | |
| Layers lifted clear of each other | 120 | 118 | 179 | 665 | by level |
| Laid out as arrays; today's atlas | 47 | 8 | 54 | 11 | by level |
| Everything else | 53 | 80 | 62 | 125 | |

Counted, for the same (levels 1 to 3 together):

| | Woman, today | Woman, faceted | Knight, today | Knight, faceted |
|---|---|---|---|---|
| Times a figure is cut whole | – | 3 | – | **7**, and 3 times his shield |
| Triangles that go into the cuts | – | 307,593 | – | 1,149,272 |
| Corners weighed / edges tried / edges drawn together | – | 1,859,237 / 268,682 / 151,497 | – | 7,247,317 / 1,077,647 / 569,236 |
| Rays | 696,158 | 1,086,020 | 986,433 | 4,648,502 |
| Allocations | 138,461 | 1,152,172 | 174,101 | 4,189,493 |
| of so many MB in all | 316 | 578 | 370 | 1,460 |

What that says, the largest first:

1. **A figure over its budget of triangles is cut again from the beginning, up to five times**, rays and all: at levels 1 and 2 the Knight is cut three times over. What had been cut could be cut on.
2. **Nothing is kept from one level to the next.** Today's look draws a coarser body for each level; this look cuts every level out of the same full one, drawn three times over, and with it the grid, the rays and the first cut.
3. **The cut itself**: seven corners are weighed for each edge that goes, each time with a walk round every neighbour, and every corner has a list of its own on the heap. Here four at once do not wait for each other over it (a fifth longer than one); on the handheld four took 2.6 times as long as one, and today's look 1.6 times: whether this is why, nobody knows yet.
4. **The body at full fineness** is five times as dear to draw as at the fineness today's levels have. The join of neck and shoulders alone, which every corner of the body and of most garments is asked about, is a quarter of all that is reckoned for the woman at level 3 (2,024 of 8,171 million instructions).
5. The one picture all are painted from takes 80 ms here, once in the life of a program, whoever is made first. It is in none of the times above, and would be in the first person's.

The tones and the numbers of the paint, which a triangle has five of, cost next to nothing.

### Step by step

The rule for every step: `make` gives the same bytes as before. Held to that are 2,402 calls of `make` and `makeProps`: the five people of the sheets at every level alone and at all together, all the ready-made ones, eighty by chance, in this look and some of
them in the others, with and without what they carry as things of their own, with a face that moves and one that does not, and every prop there is, in this look and drawn in ink. Every array of what comes back is in the sum.

Today's look is given twice: as it was when this began, which is what the aim is against, and as it is after the step, for it has the search for what covers what in common with this one and gets faster with it.

**Steps 1 and 2: a figure over its budget is cut on from what was cut, and the levels of a person are cut from the same** (all 2,402 the same).

| `make`, in ms | Today's look, before / now | Faceted, before | now | Times today's as it was |
|---|---|---|---|---|
| The woman, levels 1 to 3 together | 970 / 977 | 3,180 | 1,134 | 1.2 |
| level 1 / 2 / 3 alone | 394, 339, 332 / 375, 324, 290 | 1,167, 1,132, 1,194 | 989, 960, 940 | 2.5, 2.8, 2.8 |
| four of her at once, levels 1 to 3 | 1,377 / 950 | 3,773 | 1,241 | 0.9 |
| four at once, level 1 / 2 / 3 alone | 566, 384, 322 / 381, 344, 318 | 1,272, 1,369, 1,203 | 982, 975, 984 | 1.7, 2.5, 3.1 |
| **The Knight, levels 1 to 3 together** | 1,160 / 1,050 | 10,063 | **2,079** | **1.8** |
| level 1 / 2 / 3 alone | 489, 409, 359 / 414, 365, 330 | 4,806, 4,193, 1,582 | 1,505, 1,459, 1,194 | 3.1, 3.6, 3.3 |
| four of him at once, levels 1 to 3 | 1,126 / 1,119 | 11,021 | 2,532 | 2.2 |
| four at once, level 1 / 2 / 3 alone | 458, 413, 372 / 591, 444, 364 | 4,451, 4,486, 1,679 | 1,545, 1,530, 1,457 | 3.4, 3.7, 3.9 |
| Astronaut, Gambler, Monk, Ranger, Wizard, levels 1 to 3 | 1,237, 1,160, 886, 1,022, 1,275 / 842, 868, 776, 942, 1,048 | 5,197, 3,714, 4,356, 5,180, 5,132 | 1,298, 1,023, 1,369, 1,366, 1,451 | 1.0, 0.9, 1.5, 1.3, 1.1 |

| Counted, levels 1 to 3 together | Woman, before | now | Knight, before | now |
|---|---|---|---|---|
| Triangles that go into a cut from the beginning | 307,593 | 118,817 | 1,149,272 | 258,179 |
| Allocations | 1,152,172 | 180,587 | 4,189,493 | 351,647 |
| of so many MB in all | 578 | 314 | 1,460 | 562 |

What is done:

- The pieces of a figure are drawn once and kept until its last level is made (`FacetBuilds`), and with them the grid, the rays, how big a triangle is to be where, and the mesh they are cut from (`Cuttings`).
- What of a mesh hangs together is cut by itself, and the state it is in after each step is kept (`Cutter`). A further level, or a further round for a figure over its budget, goes on from the furthest state that was reached under the same terms. Where a term
  is another one it begins anew: a narrow thing (a strap, a belt) may be cut the thinner the further off, from the first edge on, so it is cut from the beginning at every level. That is why the Knight still has twice his triangles in cuts from the beginning.
  To let those go on too would change the file.
- What is hidden altogether is not cut at all.
- What covers what is asked again only of those corners that have a piece on their rays which comes or goes (`Covers`). Which pieces are thin enough to be left out goes by how far off a level is.
- A ray that only asks whether there is something ends at the first that is, and passes over the triangles of its own piece in one stride.
- Tones, tucks and the lifting of layers are done once a level, when it is known how it is cut, and not in every round.

**Step 3: the cut itself, the rays and what is asked for in memory** (all 2,402 the same).

`make`, in ms, the best of seven runs, with today's look *as it was when this began* built once more and timed in turn with the rest, so that all had the same machine. (The best and not the middle: this machine is shared, and the middle of the same build went from 1,460 to 1,885 within the hour, the best by a few in a hundred.
The numbers further up are middles and so a little higher.) "Times" is the last column but one against today's look as it was.

| `make`, in ms | Today's look as it was | Today's look now | Faceted after step 3 | after step 4 | Times |
|---|---|---|---|---|---|
| **The woman, levels 1 to 3 together** | 919 | 787 | 904 | **765** | **0.83** |
| four of her at once / eight | 967 / 1,960 | 822 / 1,671 | 963 / 1,945 | 854 / 1,643 | 0.88 / 0.84 |
| **The Knight, levels 1 to 3 together** | 1,087 | 929 | 1,456 | **1,403** | **1.29** |
| four of him at once / eight | 1,118 / 2,323 | 967 / 1,992 | 1,520 / 3,123 | 1,463 / 3,023 | 1.31 / 1.30 |
| The woman, level 1 / 2 / 3 alone | 368 / 325 / 292 | 315 / 275 / 247 | 770 / 759 / 747 | 649 / 629 / 623 | 1.8 / 1.9 / 2.1 |
| eight of her at once | 802 / 719 / 640 | 697 / 619 / 547 | 1,643 / 1,633 / 1,582 | 1,362 / 1,347 / 1,332 | 1.7 / 1.9 / 2.1 |
| The Knight, level 1 / 2 / 3 alone | 424 / 386 / 343 | 371 / 326 / 294 | 1,106 / 1,083 / 909 | 1,041 / 1,034 / 863 | 2.5 / 2.7 / 2.5 |
| eight of him at once | 943 / 835 / 775 | 837 / 725 / 668 | 2,384 / 2,321 / 1,995 | 2,282 / 2,238 / 1,889 | 2.4 / 2.7 / 2.4 |
| Astronaut / Gambler / Monk, 1 to 3 | 856 / 942 / 810 | 763 / 779 / 717 | 1,021 / 845 / 1,026 | 894 / 723 / 934 | 1.04 / 0.77 / 1.15 |
| Ranger / Wizard, 1 to 3 | 981 / 1,196 | 848 / 918 | 1,034 / 1,086 | 989 / 1,041 | 1.01 / 0.87 |

(Four cores: eight at once take twice as long as four. Step 4 speeds today's look up too, and its files are the same as well. Against today's look *as it is now* the Knight is at 1.51 and the woman at 0.97.)

| Counted, levels 1 to 3 together | Woman, today as it was | faceted, after steps 1 and 2 | now | Knight, today as it was | faceted, after steps 1 and 2 | now |
|---|---|---|---|---|---|---|
| Allocations | 138,461 | 180,587 | 100,909 | 174,101 | 351,647 | 164,922 |
| of so many MB in all | 316 | 314 | 267 | 370 | 562 | 480 |

What is done in it:

- **The cut.** Where a corner goes into its neighbour, those round it had all their edges priced again; now only the edge that is new to each, unless it had been the best one that went. What hangs together is cut to its end before the next thing is begun, so that what the work goes over is small. The passes
  that turn edges look a second time only where something has turned.
- **Lists.** What is found by a number (corners in one place, edges that are parted, points in a cell) stands in one stretch of memory (`core/flat.h`) in place of a piece of the heap for each; corners and triangles are counted before they are laid down.
- **Rays.** A triangle has a ball round it, and most are passed over by that alone. Which corner lies further in than the strip along the edge of a cover is asked again only near what has become bare or is no longer.
- **Lifting.** The triangles that lie near one under which something lies are gathered once for all its 10 to 45 points, in place of a ray through the grid for each; and a point on a side that had room is not asked again for the triangle on the other side of it.
- What follows for a mesh from what covers it is worked out again only when that has changed for this mesh.

**A store of its own for each figure** was not needed for what it was meant to cure here: with one figure at a time nothing is fetched from the system any more once a first one is made (seven page faults in a whole Knight), and four at once take 1.04 times as long as one, as in today's look. Whether the handheld, whose allocator
is another, still loses there is for its own numbers to say: a Knight has fewer allocations now than in today's look.

**Step 4: neck and shoulders** (all 2,402 the same). The join is asked of every corner of the body and of most garments. It is now told from bounds first: how far a corner is from the ring it is held against can change by no more than the corner itself moves, so most are decided without the angle, the powers and the roots;
those a hair's breadth from the line are reckoned in full as before. And what one garment has worked out of the same join, the next one takes. It takes 140 of 904 ms from the woman, who has all of her body drawn, and 50 from the Knight.

**How far that is.** Three levels together: the woman and the other five are well within 1.3, **the Knight is on the line** (1.29, and 1.31 with four at once), so on another machine he may be over it. **One level alone is at 1.8 to 2.7 times and will not come to 1.3 by this way:** whichever level is asked for, the whole person is drawn at full fineness, looked over for what covers
what and cut down to the size of level 0 first, and that is most of the work: of the woman's 650 ms at level 3 alone, 270 are the drawing, 100 the covers and 160 the cut, where today's look needs 292 for everything. That could only be shortened by beginning from a coarser person further off, which is another file.

**Step 5: the one picture all are painted from.** `make` does not draw it any more. The call is **`facetPicture()`**: the first one draws the picture, once for the whole program and all threads, and a game with this look calls it while it loads, as it calls `start()`. One with a renderer of its own has to call it anyway;
of one that draws with `View` and never calls it, the first `View::add` of somebody faceted draws it, not the frame that sends them. It takes 65 ms here in place of 97, and all its bytes are the same (in Node too: the comparison of the two libraries has it). `SHARED.md` says it with the other calls. The numbers above are of a program that has it already, so they
have not changed; the first person of a program is so much sooner there. Seen drawn: a person of the look beside one of today's, with `View` and without the call.

**What steps 1 to 3 cost: memory while people are made.** What is kept between the levels of a figure lies there until its last one is made. The most a program had at one time (levels 1 to 3, all of the program counted):

| At once | Woman, today as it was | today now | faceted before step 1 | now | Knight, today as it was | today now | faceted before step 1 | now |
|---|---|---|---|---|---|---|---|---|
| one | 116 MB | 112 | 131 | 147 | 128 MB | 116 | 179 | 208 |
| four | 299 | 277 | 352 | 426 | 343 | 299 | 505 | 668 |
| eight | 543 | 501 | 637 | 779 | 592 | 542 | 939 | **1,259** |

It is given back when the figure is made. Where that is too much, make four at once and not eight: with four cores it takes no longer. No one thing holds it (of the 130 MB a Knight has in use at the end, 45 are there once he is drawn and his broad triangles are divided, 20 are what the cut is made ready with, 20 what covers what, and the rest the stages of the cut and the levels that are done), and nothing has been done about it yet.

### Two questions, answered by counts; only the maker of it is built since ("A person who is changed")

**(a) A player changes something of their own person at a mirror. What could be kept, and how long would it take then?** Counted with a throw-away build that says of every piece what it is drawn, covered, sized and cut from, and how long each takes: what goes in the same comes out the same. Shares of a whole `make` of levels 1 to 3 (the woman 765 ms, the Knight 1,403);
"without helmet" is the same Knight bare-headed.

| What changes | Woman | Knight | What has to be done again |
|---|---|---|---|
| The colour of a garment | 1 % (7 ms) | 0.5 % (7 ms) | laying the levels out |
| The colour of skin, eyes or hair, stubble | 4 % (31) | 2 % (33) | painting the face (20), the tones of the head, laying out |
| The hair: another line of it | 28 % (215) | – | the hair, what it covers (head, ears, neck, shoulders), the order of layers there |
| The hair: long, ponytail, short | 42, 33, 37 % (255 to 320) | without helmet: 37, 32 % (450 to 520) | the same, and more of the shoulders under long hair |
| One garment: a belt on | 16 % (125) | – | the belt and what is under it |
| the cape off | – | 42 % (590) | shield, back and all the cape had covered |
| gloves on / off | 57 % (430) | 43 % (600) | the gloves, the whole body (its hands are under them) |
| other boots | 49 % (375) | 53 % (740) | the boots, the body, the hem of what goes into them |
| another top | 90 % (690) | 86 % (1,200) | nearly everything lies on it, under it or against it |
| The face: how it looks (brows, mouth) | 40 % (305) | 34 % (475) | the head, but with it the whole body, which is drawn in one go |
| The face: its form (`features`, the jaw) | 63 and 80 % (480, 610) | 61 and 63 % (860, 890) | head, neck and whatever sits on them: hair, hat, collar, cape |
| Its build: the shoulders / the height | 73 / 100 % | 70 / 100 % | every garment is drawn on the body; nothing stays |

How a face *moves* needs no `make`: that is `Pose::face`. What it would take:

- **`make` that goes on from a person** (a call of its own, or a thing a game holds while the mirror is open): the figure is kept between two makes. The library knows already which part has to be drawn again (`Ctx::reads`: the figure on the page redraws only those); a game build draws all of them each time.
- **Covers that take a piece in** as they now let one go (`Covers::without`): asked again are only the corners near what changed: a quarter to two fifths of them for hair or a face, four fifths and more for a top.
- **Chance that goes by the name of a piece and not by its place among them.** How big triangles are here and there, and the tone of each, is by chance from the number of the piece. A bun has a band and short hair has none: so every piece behind it has another number, and only 7 in a hundred triangles would be cut the same. **This changes the file, once, for everybody:** other triangles by the same rules (not drawn yet, so not seen). The table counts with it. Without it, it holds only for a change that leaves the number of pieces as it is.
- To have a change of the face quicker still: head and body drawn each by itself (80 to 120 ms of those numbers are the body). And for a person over their budget, as the Knight is: the last step is reckoned from how many triangles there are too many, so a few more on the head cut everything on by a hair's breadth more; that is some 30 ms, or a step rounded to whole twentieths, which would change the file of those people.
- **Room:** 70 MB for the woman and 120 for the Knight, 120 for the middle one of 150 people by chance and 220 at the most, for as long as the mirror is open. It is for one person, not for a crowd.

Colours alone are by far the best bargain: they need the finished levels and the paint of the face, hardly any room, and no change of the file.

**(b) Can two people share the pieces of the same garment or the same hair?** Not as people are made now. A garment is drawn *on a body*, every corner of it, and what is cut from it goes by where those corners lie. Of 150 people by chance (`anyone`), **not one piece was the same in two of them**. Of the 442 presets, some of which have the same body, 10 % of the triangles were drawn the same as in an
earlier one, mostly boots (19 %) and bodies (16 %), and 2.4 % were seen and sized the same as well, which is what it takes to share the cut. What two of them do share more often is the net, as many corners joined the same way: 17 % of the triangles of the people by chance, 30 % of the presets'. So a garment could be cut once on a middle body, and each wearer take that list of triangles with corners of
its own. It would save a part of the cut (a third of the woman's time) on a sixth of the triangles, about a twentieth, for triangles that fit no body quite: not worth it.

What does pay for a place full of people: **people who are one body.** Somebody who differs from a person that is there only in colours costs 1 to 4 % of a `make`, one with other hair about a third, by the same mechanism as the mirror. A game that wants forty townspeople gets them soonest from eight that are made whole and thirty-two that are those in other colours and other hair.

### On a handheld

Not measured here, but by the session that has one, with `make` of `main` (d1c2733) and of this branch (809a524, the end of step 5), in ms, the middle one of three, without the time for the one picture:

| | Today's look, before / after | This look, before | after | Times today's as it is now |
|---|---|---|---|---|
| The woman, levels 1 to 3 | 772 / 651 | 2,491 | 652 | 1.0 |
| eight of her at once | 1,656 / 1,483 | 5,529 | 1,422 | 1.0 |
| The Knight, levels 1 to 3 | 876 / 787 | 6,891 | 1,116 | 1.4 |
| eight of him at once | 1,992 / 1,844 | 16,971 | 2,532 | 1.4 |
| The woman, level 1 alone | 356 / 304 | 1,008 | 581 | 1.9 |
| The Knight, level 1 alone | 377 / 337 | 3,138 | 866 | 2.6 |
| eight of him at once, level 1 alone | 820 / 747 | 7,520 | 1,933 | 2.6 |

All 1,618 lines of finished people that were compared there, in every look, are the same as before.

### Level 1 alone: two steps that are cheap, neither built

Asked for since level 1 is what a game waits for before a person can be shown. Where its time goes, here, on a machine that was busy (so the shares count and not the milliseconds): of the woman's 646 (today's look 327), the drawing of body and garments at full fineness 217 (today's 69), what covers what 95 with 21 for its grid (59 for both), the cut 146, layers 35, the rest 130 as in today's look.
Of the Knight's 995 (354): drawing 141, what covers what 300, the cut 310, layers 73, the rest 170.

**(a) Give level 1 out as soon as it is there, before levels 2 and 3 are made.** `make` returns all of them at the end. Level 1 is done first already, and the others go on from it, so a call that hands over each level when it is ready would have the woman standing there after 581 of her 652 ms on the handheld and the Knight after 866 of 1,116. **The file stays as it is.** A change of the call and of nothing else, for every look.
It saves the wait for levels 2 and 3 and nothing of level 1 itself.

**(b) Draw the person at levels 1 to 3 as today's look draws them for those levels**, half as finely, and cut from that; level 0 stays at full fineness. **This is another file at levels 1 to 3.** It is one number (`detail` in `gameSettings`, 0.5 in place of the person's own), tried in a throw-away tree, the middle one of five runs in ms:

| | Level 1 alone, now | drawn at 0.75 | at 0.5 | Levels 1 to 3, now | at 0.75 | at 0.5 |
|---|---|---|---|---|---|---|
| The woman | 589 | 493 | **435** | 639 | 651 | 529 |
| The Knight | 924 | 767 | 879 | 1,301 | 1,115 | 1,187 |
| The person with long hair | 705 | 621 | 522 | 754 | 797 | 647 |

![Level 1, in pairs: as it is now, and drawn half as finely](results/22-level-1-drawn-coarser-a-trial.jpg)

So a quarter less for a person in cloth, and little for the Knight, whose time is in rays and in the cut of many small pieces; between 0.75 and 0.5 his times say no more than the machine's ups and downs. What looks other: the triangles fall otherwise, no fewer of them (7,391 for 6,789, 9,470 for 8,534) and no worse to my eye, from 3 m and from 1 m.
What it takes away: level 1 is no longer cut out of level 0, so a game that uses both sees a little more change where one takes over, and one that asks for all four draws a person twice.

**Proposed:** (a) in any case. (b) only with the change of the file that is coming anyway, and after the four people of the sheets and some thirty by chance have been looked at in it.

### The version in TypeScript

It has the same steps now (8fea443: `Cuttings`, `Cutter`, `Wanted.steps`, `Covers`, `FacetBuilds`) and gives the same bytes. In Node, levels 1 to 3 together, in ms, once each on a busy machine: the Knight 41,300 and now about 9,000, the Samurai 23,300 and about 5,600, the Survivor 26,700 and about 7,800, the Fairy 29,100 and about 7,900, the Goth 10,800 and about 5,300, a person by chance 3,000 to 11,100 and 2,400 to 4,800.

## A person who is changed

Asked for: a player goes through faces, cuts of hair, beards and colours and sees each on a person who fills the screen. **What is there is the foundation, in both languages, for every look: a maker.** `Flexoid.maker(game, faceResolution, out, clips)` in TypeScript, `Flexoid::Maker` in C++ (`native/src/Flexoid.h`). It makes one build after another of somebody who is changed in between, each byte for byte the one `gameData` makes of the same configuration, and does not make again what is as it was. `docs/ARCHITECTURE.md` says what it keeps ("What is kept from one build to the next").

**That it is the same** was tried by chance: 415 times somebody in one of the five looks was changed (colours, skin, hair, beard, how the face looks, its form, the build, how worn it all is or one piece, a piece's colour, another piece, the left hand, another look, all another person, or back to an earlier one), at levels 0 to 3, and compared with one made anew: none differs. `native/test/chain.cpp` is that program. In `npm run native -- facets` and in `tests/maker.test.ts` stands a short chain for each language.

**What it brings by itself**: today's looks keep what covers what, and what was drawn, from one level to the next, as this look did already. Levels 1 to 3 together, here, one at a time, the middle one of several runs (another hour than the table below, so its numbers are a little higher): a person with long hair in ink 588 ms where it was 847, the Knight in ink 624 where it was 1,000; in this look 697 for 755, and 1,373 for 1,409. A level alone is as quick as it was (351 and 339 ms at level 1, 650 and 641 at level 0). Allocations of the first: 161 MB for 299.

**What a change costs through it now** (`Flexoid::Maker` in C++, here, everything a thing can be out as an object of its own, packed; the middle one of five, in ms). A dash is no change: the Knight's hair is under his helmet, and the skin of the person with long hair had that colour before.

| | Anew | Nothing changed | A garment's colour | Skin | Hair's colour | Eyes | Cut of hair | Beard | Brows and lines | Jaw and nose | One piece torn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Level 1: long hair, in ink | 286 | 18 | 18 | – | 114 | 116 | 214 | 241 | 258 | 293 | 373 |
| the Knight, in ink | 339 | 19 | 18 | 163 | 152 | 154 | – | 299 | 308 | 346 | 315 |
| light cloth, this look | 515 | 63 | 64 | 65 | 66 | 67 | 367 | 389 | 468 | 524 | 627 |
| the Knight, this look | 984 | 192 | 193 | 190 | 189 | 192 | – | 864 | 934 | 1,000 | 855 |
| Levels 1 to 3: long hair, in ink | 549 | 30 | 29 | – | 286 | 292 | 453 | 503 | 506 | 532 | 633 |
| the Knight, in ink | 572 | 29 | 30 | 400 | 388 | 393 | – | 552 | 559 | 586 | 543 |
| light cloth, this look | 665 | 177 | 189 | 174 | 179 | 192 | 522 | 551 | 614 | 673 | 785 |
| the Knight, this look | 1,319 | 451 | 452 | 450 | 470 | 484 | – | 1,214 | 1,278 | 1,312 | 1,197 |
| Level 0: long hair, in ink | 445 | 122 | 121 | – | 144 | 142 | 310 | 371 | 405 | 460 | 559 |

So at level 1 **a garment's colour is there in 18 ms in today's look, and any colour in 65 to 190 in this one**, before anything of the quick way below is built. Another cut of hair takes three quarters of a person made anew, a face nearly all of one: far from the 100 ms.

**What a player waits for** (`view --mirror top:shirt,bottom:trousers,boots:combat --levels 1 --level 1`, on a PC that other programs were busy on; one person who fills the picture, each change asked for as soon as the one before is seen; the usual one and the longest, in ms, from the asking to the frame that shows it):

| | Skin | Colour of hair | Colour of eyes | Face | Cut of hair |
|---|---|---|---|---|---|
| In ink | 157, 250 | 253, 259 | 197, 203 | 505, 545 | 303, 335 |
| In ink, hurt and bleeding | 181, 228 | 201, 225 | 115, 154 | 286, 344 | 276, 315 |
| This look | 84, 99 | 91, 112 | 85, 89 | 486, 673 | 334, 471 |

Nearly all of it is the making, on its own thread. The machine's ups and downs are as large as the difference between the first two rows, which make the same person. The drawing thread takes a changed person over in 0.4 to 1.3 ms; the longest from one frame to the next was 8.2 ms. In no frame was there nobody, and the last picture is, pixel for pixel, that of the person made anew. Not timed on a handheld.

### How the quick change could go on

Of this only the calls (4) are built. Where a time stands it is reckoned from the parts below, not measured.

What a level costs, for the person with long hair in ink, in ms:

| | Level 1 | Level 0 |
|---|---|---|
| The body drawn | 29 to 33 | 46 |
| The garments drawn | 24 | 40 |
| Shade where things touch | 12 | 14 |
| The face's shapes | 18 to 20 | |
| The face painted | 31 to 33 | 180 |
| The grid and what covers what | 71 to 81 | 146 |
| Thinned | 50 to 59 | 17 |
| Layers lifted clear | 37 | (in the thinning) |
| The atlas, the weld | 9, 6 | 50, 37 |
| Before and after the thinning, and the rest | 37 | |
| Packed (`packGame`) | 2.5 | 25 |

In this look, level 1 of a person in light cloth (602 in all): the body 99, garments 88, what covers what 97 and its grid 22, the cut about 120, layers 37, the face painted 19, its shapes 18, shade 12.

1. **The colour of a garment, of nails, of hair on the head** goes only into the colours of its own corners (`GameChannel` says which). Kept: the arrays of the level, and each corner's shade before the colour was laid on it. Then it is a run of numbers written anew, well under 1 ms, and exact. (A thing that glows has its colour in the picture at level 0.)
2. **Skin, brows, lips, eyes** are painted, and in today's looks the picture has a say in how the head is thinned. So: at once the picture in the new colour on the head as it is, which nobody can tell from the exact one, and the exact one after it. The painter (`FacePainter::rowsOf` in `native/src/body/head.cpp`) is nearly linear in the colours: with the shares of skin, brow and lip kept for each pixel a new picture is a sum. Exact is then the thinning of the head alone, if each mesh keeps its order of lines to go and the orders are merged (`thin` has one heap for all meshes, but apart from layers under hats and hoods none asks for another's): some 70 ms at level 1.
   In this look the picture has no say in the cut. If `Cuttings::done` is parted into places (kept) and tones, a colour is exact in some 30 ms.
3. **Hair, beard, face**: the body and the clothes stay as they were drawn. What covers what has to be asked again only within some 6 cm of the pieces that went and came, on both sides, since what lay under the old hair comes out again. With that, and the kept orders of the thinning, **I reckon 100 to 140 ms at level 1 and 180 at level 0, exact.** So the 100 ms are in doubt on one thread. What would hold them: the neighbours of the one that is shown made ahead (the next and the last on the D-pad), or a person that is there soon and is not yet the exact one.
   In this look add the cut of what changed, and the cut of all, if the person is over the budget or a piece's number moves: that is what chance by the name of a piece is needed for.
4. **The calls**: in `flexoid.h` a `Maker` with `make(configuration)`, exact, and one that gives what can be had soon; `reach`, the hands and the clips of a person whose body stays are taken over, `kept` is packed anew, for it has the configuration in it.
   `View::change(Kind, Person)`: whoever stands in that kind is drawn as before until the levels in use are on the card, with their wounds cut anew for them (`PatchesOn`), and only then the kind is exchanged. Today a kind is given once by `add` and never changed; `KindOn::person` is shared with whoever cuts wounds meanwhile, so the old one has to live until that is done. What is sent in a frame is held by `ViewOptions::sent` already; a colour alone could send only the runs that differ.
   `Figure::change(kept)`: the same moment of the same clip, with the face and what is held.
5. **Each level when it is ready** fits into the same calls: a level is handed over as `make` finishes it, and `View` takes a kind that has only some of its levels.

Wounds and bandages (`Person::places`, `Person::joints`, `View::patch`) are laid on a level that is made, by its corners: another colour can leave them, other hair or another face has them cut anew.

## Long hair from behind, and black triangles on dark cloth (asked for on 8fea443)

Seen in a game, in a person with `hair: 'long'`, a dark red robe and dark breeches. Both were drawn here first as they were described, then mended, and are beside each other below, drawn by the same renderer (Vulkan) with the library before and after.

![Before above, after below: from behind at 1.4, 3 and 10 m (the last enlarged), from the front at 2 m](results/18-long-hair-before-and-after.jpg)

**1. Long hair was read as a face with a beard.** That was not the cut: the hair was drawn so. This look has the skull of a real head, which stands out over the neck, but its hair was still laid for the round head of the others: the sheet of hair under the locks stood out through them behind as a smooth bowl with bands across (the "face"), and the locks went in
under it, into the hollow of the neck and under the collar, and came out again below (the "beard"). Now:

- the sheet lies under the locks, as it does already in the look that is nearest to a photograph;
- a lock does not follow the hollow of the neck: it hangs from the skull to the shoulder blades nearly straight, over the collar. From behind, the hair of this person went in by 4.3 cm at the neck; now it is 0.2 at the most;
- no two locks bend at one height, or there would be lines across them all;
- of the chance in the tones of hair most is a lock's own now, so it is seen as one from its root to its tip; one triangle of it is turned and set apart from the next by half as much as before.

All 40 cuts were looked at from behind (three.js); eight are drawn otherwise, and all eight had the same fault, some worse than `long`: `bob`, `nilewig`, `long`, `mullet`, `ringlets`, `locs`, `halfup`, `sidecut`. `long` was looked at in Vulkan too: at 1.4, 3 and 10 m and from the front, at levels 0 to 3, in white, brown, red and black; and, before the last two points, on a big and a small body, in armour, with a hat and with a cape.

![The eight cuts, before above and after below, in the order of the list](results/20-long-cuts-before-and-after.jpg)

**2. Single triangles were nearly black.** Not by their tilt, nor by the chance in their tone alone: without either, the darkest twentieth of the skirt stays where it was. It was two things that add up. A triangle in a fold was darkened by the fold and once more by chance (0.44 × 0.7), and then came the paint inside it, whose strength goes by how dark the colour is: on a colour as dark as that, slope,
dabs and line together took away all the light there was, to 0. Now fold and chance together darken cloth and leather no further than to 0.57 (it was 0.31), and what the paint takes away it takes in shares, so that the darkest dab is a dark of the colour and not black. It is one rule for all cloth, so the darkest triangles of light cloth are less dark as well.

![The robe, a dark brown jerkin and a light robe, from behind and from the front, before above and after below](results/19-dark-cloth-before-and-after.jpg)

| The skirt, as light (linear, of 1) | Behind, 3 m: middle | darkest twentieth under | as a share of the middle | Front: middle | darkest twentieth under | as a share |
|---|---|---|---|---|---|---|
| Without a style | 0.0134 | 0.0082 | 0.62 | 0.0653 | 0.0355 | 0.54 |
| This look, before | 0.0116 | 0.0046 | 0.39 | 0.0508 | 0.0170 | 0.33 |
| **now** | 0.0118 | 0.0062 | **0.52** | 0.0518 | 0.0241 | **0.47** |
| now, in a light colour | 0.1111 | 0.0583 | 0.53 | 0.3294 | 0.1496 | 0.45 |

(Another place, light and distance than those in the request, so its 0.0092 and 0.0054 are not among them.) Held against its neighbours, the darkest hundredth of the triangles of the robe had 0.41 of their light and has 0.60; the lightest twentieth has 1.43 where it had 1.46. So the liveliness stays, and dark lies in folds. A test holds both (`tests/facet.test.ts`), and 8fea443 fails it on either.

**The middle tone: is it meant that it is darker?** What is meant is the room, not the darkness. A triangle may be up to 1.45 times its colour, and to have room for that on a light colour the look begins from 0.78 of it (`ROOM`); a person's light and the paintings agree by firelight, where that was set (18.9 of 255 where the painting has 19.0, sheet 02). By day it is too dark: this skirt has 0.88 of today's light from behind and 0.79 from
the front, and the coat and the red robe by day have 36 and 33 where the paintings have 41 and 42. **With 0.87 in place of 0.78 the skirt has today's middle tone from behind (0.0134) and 0.88 of it from the front**, tried here and drawn, and the share of the darkest stays as it is. It is one number in each library and costs nothing, but it makes
everything of the look a ninth lighter, skin too, so it is not done unasked. Proposed: with the next change of this look's file, which comes anyway with the quick change at a mirror.

**What it costs to make a person: nothing that could be measured.** The person of the pictures, the woman and the Knight, levels 1 to 3 and level 1 alone, before and after in turn, five times five runs: 1,380 and 1,196 ms, 1,144 and 1,127, 1,993 and 1,917; alone 887 and 1,037, 974 and 975, 1,433 and 1,457 (the middle of the middles; the machine was busy and goes up and down by more than that). The person has 16,066 triangles in all for 16,202.
Allocations, which do not go up and down: 131,311 for 130,105, 100,991 for 100,907, and the same for the Knight.

The six sheets were drawn anew and stand beside the paintings as before ("The six sheets, measured"): on their cloth the grain is down by a tenth, the step between neighbours by up to 7 in a hundred, and the light is up by 2 to 4.

## Black triangles on plated hands (asked for on feb0eec)

**No, the mend of dark cloth in 68b133a does not reach them, and they are no dark tone.** They are the brown leather glove that carries the plates. Coloured bright green for a trial it showed where: over the whole of every fingertip and in a broad ring round each joint, where today's look has narrow strips.
Two causes. The last plate of a finger is about 1 cm long, shorter than a triangle of this look, so the cut drew it together and the leather stood 1 cm out of it. And the glove was nearly as thick as the ends of the plates, so at a bent joint its corners stood out between them.

**What is done**, in this look alone (`fingerPlates`, `underPlates` in `src/parts/gloves.ts` and its twin): the last plate is a cap over the fingertip, the middle one begins a little before the joint, and the glove lies 3 mm deeper. Both gloves with finger plates have it, the gauntlets and the powered ones.
The ring of brass on the cuff of the gauntlets, which was sunk in the cuff at levels 1 to 3, stands 6 mm higher and is seen again.

![Before above, after below](results/23-plated-hands-before-and-after.jpg)

What is still dark is meant: the palm, the root of the thumb and a narrow joint, as in today's look.

**What it costs:** nothing to make (the Knight, three levels, on a quiet machine: 1,403 ms where it was 1,439; the powered gauntlets 676 for 683). The gloves have fewer triangles: a person in nothing but gauntlets and briefs 5,753 for 6,155 at level 1, 2,406 for 2,844 at level 2, 1,162 for 1,221 at level 3.
**The Knight has more at level 1, 9,514 for 8,534**, and fewer at 2 and 3 (4,721 for 5,137, 2,966 for 3,041): of cape, shield, armour and hands together they come to the budget of 8,000 for a level, above which everything is cut coarser by a step, and now it takes one step less. So near that edge a small change moves the whole figure; that is as it was.
What that costs to draw on a handheld cannot be measured here. For whoever has one, with the numbers of `view`: the Knight at level 1 as they are (9,514 triangles) beside the same person without the gauntlets' cuff and hands bare (9,368), without cape and shield (7,785), and the woman of sheet 02 (6,789), forty of each. If the first is dearer than the third by more than its triangles are, the budget is worth being held more tightly.

### What it costs to draw on a handheld

One sitting on 2026-12-27, `view` at 1920 × 1080 and medium quality, level 1, walking, 240 frames, each run twice, the second time in the opposite order: the two never differ by more than 0.02 ms of the card. Forty figures are posed, but medium quality draws 30 people at the most, so the card's times are of 30. They are of the whole frame, with ground, sky, shadows and finish; what of it is the figures' own was not measured apart. In ms, the mean of the two:

| | Triangles a figure, this look / today's | Card, this look | Card, today's | Processor (posing 40, looking round, recording), this look | Processor, today's | One made at level 1, this look / today's |
|---|---|---|---|---|---|---|
| The Knight | 9,500 / 8,378 | 6.98 | 7.40 | 4.8 | 5.1 | 779 / 375 |
| with bare hands | 9,404 / 8,376 | 7.04 | 7.36 | 4.9 | 5.0 | 747 / 380 |
| without cape and shield | 7,818 / 7,996 | 6.82 | 7.36 | 4.7 | 5.0 | 668 / 357 |
| The woman | 6,775 / 7,963 | 6.54 | 7.10 | 4.6 | 4.9 | 529 / 338 |

- **This look is cheaper to draw than today's**, by 0.3 to 0.6 ms a frame, also where it has more triangles. It has no pictures of a person's own on the card, where today's has 5.4 MB for one at level 1.
- **The budget need not be held more tightly.** The Knight has 22 % more triangles than without cape and shield, and the frame takes 2 % longer. With bare hands he has 1 % fewer and costs 1 % more.
- **It is dearer to make**, 1.6 to 2.1 times today's at level 1 alone.

A test holds it (the farthest corner of a hand is of a plate, and of the fingers' surface less than 0.3 is glove); without the mend it fails, the leather 1 cm further out than any plate.
Seen in Vulkan, at levels 0 to 3, at rest and with bent fingers. C++ and Node are the same (`facets`, `parts`, `chance`, `people`: 1,588 lines).

## Ready to be looked at elsewhere

**33fbc3e is what was measured on a real card and on a handheld**, after fe4a751, where the measurement began: each passed the whole test suite (59 files, 1,110 tests). The two differ in the colours of blades and in nothing that costs time.

**The look is on `main` since d1c2733.** It was joined there by the session on the PC, which tested the join; this branch goes on from it. Whether that changed any picture was looked at here, in Vulkan on the processor, with the library as it was before the join (d110761) and after it (5c43d4b): eleven pictures, by day, by night, in the evening, a face close by, a blow with a sword, at the lowest and the highest quality, at level 2, things that lie about, and forty people.
Nine of them are the same but for three pixels at the most, each by 1 of 255 (the shaders were compiled anew: `main` draws figures without `centroid`). The other two have the Knight in them, and there it is his round shield, which hangs lower and further off his back: `main` had made it anew, so that he can take it (9dfce03). Of the look itself nothing has changed.

### The people of the sheets as files

`people/` has their configurations, which `view` and a game read, and `sheets/` the specs the sheets were drawn from, which `scripts/shot.cjs` reads. **They are four people, not six**: the woman of sheet 02 is that of 03, 08 and 09 as well, and the man of 05 is the man of 04 without his scabbard, which is why he has
a file of his own. (This report spoke of six people in two places; that was wrong.)

| File in `people/` | Sheets | Clip and moment of the sheet, for `view` | Triangles at levels 0 to 3 |
|---|---|---|---|
| `02-woman.json` | 02, 03, 08, 09 | `--clip Idle --after 0.5` (both are what `view` does unasked) | 10,597 / 6,789 / 3,550 / 1,884 |
| `04-man.json` | 04, 09 | the same | 13,798 / 8,033 / 4,304 / 2,247 |
| `05-man-cutting.json` | 05 | `--clip GreatSlash --after 0.75 --props` (`--props` gives him the sword) | 13,712 at level 0, with the sword |
| `06-old-man.json` | 06 | `--clip HoldTorch --after 0.5` | 10,132 / 6,530 / 3,138 / 1,771 |
| `07-heavy-set-woman.json` | 07 | `--clip HandsOnHips --after 1` | 13,422 / 7,542 / 4,252 / 2,299 |

The man has 288, 288, 185 and 74 more than in the table under "Triangles": the sword in his scabbard, which is a thing of its own as it can be drawn.

In Vulkan, from the top of the repository, once `npm run native` or CMake has built `view`:

```bash
native/build/bin/view out.png --who @docs/looks/faceted/people/02-woman.json --style faceted --levels 0 --level 0
native/build/bin/view out.png --who @docs/looks/faceted/people/05-man-cutting.json --style faceted --clip GreatSlash --after 0.75 --props --levels 0 --level 0
```

**The files name no style, so `--style faceted` has to be said**; `--style inked` draws the same person in today's look. (With a style in the file `--style` would be passed over without a word.) `--hour 0 --lamp` is midnight by one lamp, `--turn` turns them, in radians.
**A level is best asked for twice, `--levels 2 --level 2`**: so only that one is made, and only that one can be drawn. With `--levels 0,1,2,3 --level 0` the level is reckoned from how far off the point is that is looked at, and who stands further off than that point gets the next one, in today's look as in this;
the line `view` prints says how many were drawn at which. Several people stand in a row: `--who @a.json,@b.json`.
`view` has neither the firelight of the sheets nor the flame over the old man's hand: both are of the stage in `demo/stage.ts`. A sheet itself is drawn in three.js, with the dev server running:

```bash
node scripts/shot.cjs docs/looks/faceted/sheets/02-woman-front.json out.png
```

`--style` goes for what is in their hands too, and only it does. That is how a mistake in this report came about: until now the sword of `14-vulkan-moving.jpg` was one of today's look in the hand of a man of this one, for his style was in his file alone, and no blade of this look had been seen in Vulkan. The picture is drawn anew, with the sword close by at its end.

Tried: all five files in Vulkan with the clips named here, and two of the eight sheets from these files, which come out the same, to the last pixel, as the pictures those in `results/` were put together from.

## Its ninth note (on fe4a751), received 2026-12-26

It accepts the look by eye, and asks for the measurement next and no more drawing. Of what it names:

1. **The files of the people**: above.
2. **The blade**: done, after fe4a751. Its bright sides lean to the ground in the sun and its dark ones to the sky, as in the painting, and its edges are less white, though still the lightest of it. It goes for all blades. Only the colours of those triangles change, no shader and no number of triangles, so what is measured on fe4a751 stays good.
   Seen in three.js: sheet 05 whole and near, and a greatsword, a sword, a sabre, a machete, a dagger and a katana held low, in the sun and in the shade. In Vulkan: the greatsword, near and in three moments of the stroke.
3. **Arms and hands in 02**: the pose of the clip, as said under the eighth note, and left. The same woman in today's look was drawn beside her: she stands the same.
4. **If the corners turn out dear on the handheld**, the lamps and the sky move to the pixel, as said under the eighth note. What to look at in the table for that: the time by a lamp beside the time without, and the crowd at level 3, where there are most corners to a pixel.

## Its eighth note (on b6529a9), received 2026-12-26

It judges the robe and the leather coat as right; they are left exactly as they were. Of what it says is left:

1. **The ground** (`demo/stage.ts`, the stage of the sheets, no part of the look): done. The black holes were no holes: the corners were pushed about so far that some triangles were turned over and lit from below, and by a fire hardly higher than the ground a slope of a few
   degrees is black. The corners move less now, the ground is all but level, its triangles are smaller (110 a side where there were 76) and nearer each other in tone, and it is lit from the fire on the left and goes dark behind the figure.
   The cold light on the wall is behind the head again.
2. **The sash**: done, for the wrapped robe in this look alone (`woundSash` in `src/parts/nations.ts`). It is wound three times, each turn with creases in its tones and dark where it goes in under the next. There is a knot, a little to the left, and out of it hang a short end and
   a long one, dark under the knot, in two folds, broader downwards and cut off aslant. Half of it lies in triangles of 3.4 cm and less.
3. **The blade**: done. Its flat sides are each of one tone, with no paint laid on them (that was what ran across), darker than before, and the two edges are the lightest of it. (Their colours went on under the ninth note.)
4. **Hands and stance**: that is the pose of the clip and not the look, so it is left. The figure of sheet 02 plays `Idle`, which every figure of the library stands in when nothing else is asked for: arms a little away from the body, fingers half closed. In the looks of today it stands the same.

**Its two findings, before it is measured.**

*Work in the corners costs more on a handheld.* Then this is what to look at first there, for **the corner's shader of this look is not plain**. It works out the light of a triangle once, at its first corner, so that the pixel has only the shadow and the paint to do: the sun, the clouds'
shadow, the sky, up to four lamps, and seven numbers for the paint. Nothing of it is worked out for a corner that needs it not, as there is one corner to a triangle. How it stands here, drawn into a picture of 96 × 54, where there is hardly anything but corners
to work out, less the shadows and the empty scene: forty Knights take about 64 ms at level 2 where today's look takes 88, and 50 at level 3 where it takes 60; a lamp makes no difference to be told from the noise. So here moving a corner with its bones is most of it, and lighting it little.
That is a processor, and a handheld may well say otherwise. If it does, the lamps and the sky can go to the pixel, which has the place and the normal already and would want one colour more; that is a change to `facet.vert` and `facet.frag` alone.

*A table of numbers in a shader, read with a reckoned place, was refused by a driver.* There is none in `facet.vert`, `facet.frag` and `paint.glsl`: what would be one, the nets, is a picture, and which of its four channels is read is picked by a product and not by a place. What is read by place are the frame's own
buffers (bones, lamps, figures), as in today's looks.

**How many triangles one person is**, beside today's look (corners behind the stroke; the other three people of the references are under "Triangles" below):

| | | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|---|
| Woman in a robe | this look | 10,597 / 10,649 | 6,789 / 6,846 | 3,550 / 3,611 | 1,884 / 1,954 |
| | today's | 89,105 / 55,793 | 7,965 / 6,042 | 4,974 / 4,140 | 2,482 / 2,417 |
| Knight (full armour) | this look | 22,632 / 22,763 | 7,047 / 7,185 | 4,281 / 4,462 | 2,799 / 2,978 |
| | today's | 72,044 / 50,175 | 7,991 / 7,491 | 4,994 / 5,273 | 2,500 / 3,124 |

A crowd of forty Knights, thirty of them in view, is 128,400 triangles at level 2 where today's is 149,820, and 83,850 at level 3 where it is 75,000, with 89,000 corners where today's has 94,000. A flat triangle can share no corner with the next, so near by, at level 1, this look has a few more corners than
today's though fewer triangles.

Seen in three.js: the six sheets, whole and near; the sash by day and by the fire from three sides, standing, sitting on a chair and on the ground, and in a run; the sword of sheet 05 close by. In Vulkan: the four people by day and by a lamp, the levels, the run and the stroke. In one moment of the run
the long end stands off the knee with a small gap under it. C++ and Node make the same of it: `facets` 116 lines, `props` 552.

## Its sixth note (on 178347f) and its seventh, received 2026-12-26

The newest first; like the others they can not be answered from here. What the sixth asks for is added to `REQUEST.md`; the numbers are in `SHARED.md`.

1. **The folds are no stripes any more**: done. No fold is cut into cloth now. The triangles of a skirt, a cape or a wide sleeve are as even as anywhere, and a fold is only in how light each of them is: a run of lighter ones
   beside a run of darker ones, by where the middle of each lies. Each begins at a height of its own under the belt or the shoulder, gets three times as broad on the way down and ends, some at the hem and some well above it, with short ones between the long.
   The cloth still stands out by 1.1 cm where it is light, so that the outline and the hem are not straight.
2. **Smaller triangles on clothes**: done, with a net read from a picture, as you proposed. The mesh has about as many triangles as before. Each one of cloth and leather from 3.6 cm on is laid over one of sixteen uneven nets, corner on corner, so it shows as
   three to fourteen smaller ones; those are 2 to 3 cm broad, in sheet 02 about 2 in a hundred of the picture's width. All are in one picture of 512 × 256, drawn once by the code. A pixel reads it at one place, and the noise it used to work out for the dabs
   is in the picture too, so a pixel has less to work out than before; in software that can not be told from the noise.
3. **The blade**: done. It is a few flat sides along its length, one bright, one grey, one dark, between two thin light edges. It goes for whatever is of metal, flat, long and without a hole: swords, sabres, daggers, scythes, a ploughshare. A saw is still small triangles, and a sickle a row of short pieces.
4. **The ground** under the figures is `demo/stage.ts` and was left as it is.
5. **`centroid`** (the seventh note): none of this look's shaders has it, and none had. The shader of today's looks has it on two inputs (`native/vulkan/glsl/figure.frag`), and this branch is not to touch those: whoever measures there may try it.

Seen in three.js: the six sheets, whole and near; capes from behind on a knight, a wizard and a ranger; swords, a sabre, a machete, a dagger, a scythe and a saw. In Vulkan: the four people by day and by a lamp, all levels, a run, a stroke with the sword, a robe and a blade close by, forty knights.

**How near it comes.** On the cloth of the six sheets the step between neighbours is the painting's to within about a tenth on five, and a third more on the robe of sheet 02, where light and dark folds lie side by side. The grain is within a tenth on the robe by the fire, and a
quarter to two fifths less than the painting's on the coat and by day. Of pale cloth in a strong light the nets show less than of dark, as all of the paint does.

**Changed with it:** the wrapped robe (`crossrobe`) has no band down its skirt in this look: the one that comes down from the collar ends at the sash, as in the painting. From there to the hem it was one more stripe. The other looks have it as ever.
The fire of the sheets has a finer shadow map (`demo/stage.ts`): the hand's shadow on the hip was ragged. It is less so and not smooth yet, as the near piece of sheet 02 shows at its upper edge. It is the lamp of the sheets, not the look.

**Found on the way, and mended:** a wide sleeve with its edge turned in had black triangles inside that edge in this round's first state (the pleated gown, the graduation gown). The C++ did not show it; holding the two against each other did. A test holds it
now, and the check that dresses every part looks for triangles without a colour.
Mended as well: sitting, the robe came through the end of its sash, which was so before and had got worse with the even triangles; the ends lie 14 mm off the skirt now.

**What it costs beside 178347f**: 4 to 11 in a hundred fewer triangles at level 0, 16 fewer to 8 more at level 1, 16 fewer to 5 more at level 2, 6 to 24 fewer at level 3. In time a little less, as far as it can be told from the noise: in shares of what today's look takes in the
same run, the woman 0.89 (0.88 before), her face 0.91 (0.91), forty Knights 0.63 at level 2 (0.64) and 0.76 at level 3 (0.77). The picture is 0.7 MB with its smaller sizes, once for everybody.

## Its fifth note (on b8280b6), received 2026-12-26

Its first and third points were done in another way than the sixth note wants, and are now as said above. The numbers here are of 178347f.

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
| 02 | robe, front | 5.1 / 6.6 | 19.0 / 2.7 / 6.4 | 18.9 / 2.5 / 7.6 |
| 03 | robe, side and back | 5.1 / 6.6 | 17.4 / 2.2 / 5.4 | 11.6 / 1.7 / 4.3 |
| 04 | coat | 5.3 / 6.9 | 15.6 / 3.7 / 5.5 | 9.1 / 2.2 / 5.4 |
| 05 | coat, by day | 5.3 / 6.9 | 41.3 / 6.2 / 17.4 | 35.7 / 4.0 / 17.0 |
| 06 | red robe | 5.4 / 7.3 | 41.9 / 4.6 / 13.2 | 33.1 / 3.2 / 10.7 |
| 07 | apron and skirt | 5.2 / 7.0 | 36.5 / 5.2 / 10.3 | 37.7 / 3.4 / 9.3 |

The edges are those of the mesh; the triangles of the nets on it are 2 to 3 cm broad. The library's numbers are of the sheets drawn on 2026-12-27, after dark triangles were mended.

Over a whole sheet, with sky and ground, the grain is 1.2, 1.4, 1.2, 3.6, 3.6 and 3.6 for sheets 02 to 07, less than for the sixth note since the ground is quieter, where the paintings have 1.5, 1.6, 1.7, 4.9, 3.3 and 5.3.
With the plain triangles it was 0.6 to 0.9. The light of 02 is 16.9 over the whole sheet, the painting's 16.7; on the cloth away from the fire this look is
darker than the paintings, by a third on the robe from the side and by two fifths on the coat. That is the light of the stage, not the colour of the cloth: by day the coat has 36 where the painting has 41.

**Where it still falls short:** by day the paintings have a third more grain on cloth than this look; it was not aimed at, since the fourth note asks for paint and not for that number. Part of theirs is the tooth of the paper, over everything alike, and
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
| `14-vulkan-moving.jpg` | four moments of a run, three of a stroke with the sword, and the sword near | Vulkan |
| `15-vulkan-crowd.jpg` | forty of the preset Knight | Vulkan |
| `16-parts.jpg` | one of the 22 sheets every part was looked at on | three.js |
| `17-faces-that-move.jpg` | rage, laughter, a shout, tears, no expression, a smile | three.js |
| `18-long-hair-before-and-after.jpg`, `19-dark-cloth-before-and-after.jpg` | the two faults seen in a game, 8fea443 above and mended below | Vulkan |
| `23-plated-hands-before-and-after.jpg` | the hands of the Knight and the powered gauntlets, close by, before and after | Vulkan |
| `22-level-1-drawn-coarser-a-trial.jpg` | level 1 as it is and drawn half as finely, a trial | Vulkan |
| `21-animals-a-trial.jpg` | twelve animals as they are and cut, for the plan | a script, plain light |
| `20-long-cuts-before-and-after.jpg` | the eight cuts whose long hair hangs otherwise now | three.js, a plain drawing of the triangles |

In 02 to 09 the reference is on the left and the library on the right. 02 to 07 were drawn anew on 2026-12-27, after dark triangles were mended; 14 on 2026-12-26 for the ninth note, 08 to 11 and 13 the same day for the eighth, 12 and 15 to 17 for the sixth.

## How it is chosen

`style: 'faceted'`, a fifth name beside the four stops of the dial. Any one part of a style (`shape`, `surface`, `lines`,
`motion`) can be `2` in place of a number from 0 to 1, which is the faceted answer for that part alone.

## What is done, and what has been seen

| Part of the work | State | Seen with |
|---|---|---|
| Body, with a person's proportions | done | three.js, Vulkan |
| Face in planes, eyes that glow where they are light | done | three.js, Vulkan |
| Hair and beards as shards, a bun, a braid, loose wisps, long locks that hang over the collar | done | three.js: all 40 cuts from behind. Vulkan: a bun, a braid, short and long hair |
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
| C++ twin | done; its meshes, files and packs are the same as Node's | by comparison: 118 lines of `facets`, 5,976 of `door` |
| Wounds (`patch`) | done, in `main` | Vulkan: a man badly hurt, at level 1. Bandages, burns and blood not |
| A person who is changed (`maker`) | done, the same from both languages, and in `flexoid.h` | nothing to see: the files are those of a person made anew |
| The paint inside a triangle, the nets on cloth and leather | done; the one picture it is read from is drawn by the code, the same to the last byte in both languages | three.js, Vulkan |
| Folds in the tones; blades | done | three.js: the six sheets, three capes, seven kinds of blade. Vulkan: robes, a coat, a skirt under an apron, the greatsword |
| The robe's sash, wound and knotted | done | three.js: standing, sitting, running, ragged and torn, on a big and a small body. Vulkan: standing by day and by a lamp, and a run from behind |
| Animals, dragons and the like | a plan (`ANIMALS.md`); asked for in this look, they come out in a storybook's soft paint | a trial cut of twelve, drawn by a script that is not in the library |

## Numbers

### Triangles

The same configuration in the default look (`inked`) and in this one, as game builds, triangles / corners:

| | | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|---|
| Woman in a robe | inked | 89,105 / 55,793 | 7,965 / 6,042 | 4,974 / 4,140 | 2,482 / 2,417 |
| | faceted | 10,597 / 10,649 | 6,789 / 6,846 | 3,550 / 3,611 | 1,884 / 1,954 |
| | faceted, before | 11,782 / 11,829 | 7,954 / 8,015 | 4,113 / 4,178 | 2,231 / 2,301 |
| Man in leather | inked | 81,139 / 52,513 | 7,981 / 6,278 | 4,982 / 4,325 | 2,481 / 2,411 |
| | faceted | 13,510 / 13,546 | 7,745 / 7,800 | 4,119 / 4,247 | 2,173 / 2,239 |
| | faceted, before | 14,296 / 14,333 | 7,393 / 7,465 | 4,530 / 4,663 | 2,458 / 2,527 |
| Old man | inked | 97,933 / 62,251 | 7,980 / 6,140 | 4,974 / 4,184 | 2,474 / 2,448 |
| | faceted | 10,132 / 10,175 | 6,530 / 6,571 | 3,138 / 3,177 | 1,771 / 1,807 |
| | faceted, before | 11,227 / 11,271 | 7,672 / 7,719 | 3,701 / 3,740 | 2,100 / 2,142 |
| Heavy-set woman | inked | 91,911 / 58,560 | 7,983 / 6,139 | 4,979 / 4,171 | 2,474 / 2,361 |
| | faceted | 13,422 / 13,470 | 7,542 / 7,595 | 4,252 / 4,313 | 2,299 / 2,369 |
| | faceted, before | 15,047 / 15,095 | 7,003 / 7,063 | 4,787 / 4,858 | 3,012 / 3,087 |
| Knight (full armour) | inked | 72,044 / 50,175 | 7,991 / 7,491 | 4,994 / 5,273 | 2,500 / 3,124 |
| | faceted | 22,632 / 22,763 | 7,047 / 7,185 | 4,281 / 4,462 | 2,799 / 2,978 |
| | faceted, before | 23,677 / 23,806 | 7,188 / 7,332 | 4,079 / 4,268 | 2,971 / 3,152 |

"Before" is 178347f, with the folds in the mesh.

So level 0 has a tenth to a third of the triangles, level 1 has 3 to 19 in a hundred fewer and level 2 has 14 to 37 fewer. At level 3, the crowd's,
the first four have 7 to 28 in a hundred fewer, and someone in full armour an eighth more: with only 2,500 the
knight's helmet was gone, so this look may have 3,500 there. Levels 1 and 2 have today's budgets, 8,000 and 5,000.

An atlas is 2,048, 1,024, 512 and 256 pixels wide at the four levels of today's look, and 4 pixels in this one; beside it the one picture of 512 × 256 that all share.

### Length of the edges

On the full build, by surface: half of it lies in triangles with shorter edges than the first number, nine tenths in ones with
shorter edges than the second (the mean of a triangle's three).

| | Half | Nine tenths |
|---|---|---|
| Robe | 5.1 cm | 6.6 cm |
| Old man's robe | 5.4 | 7.3 |
| Heavy-set woman's shirt | 5.2 | 7.3 |
| Her skirt | 5.2 | 6.7 |
| Man's coat | 5.3 | 6.9 |
| His trousers | 7.0 | 9.8 |
| Knight's cape | 7.4 | 10.0 |
| Sash of the robe | 3.4 | 5.1 |
| Trims | 2.4 to 3.5 | 3.3 to 4.7 |
| Knight's breastplate and arms | 4.3 | 5.6 |
| Bare skin of the woman | 7.0 | 10.5 |
| Hair | 2.8 | 3.9 |
| Boots | 2.2 to 3.7 | 3.0 to 5.4 |
| Belts and straps | 2.4 to 3.3 | 3.7 to 4.4 |

A blade is not in it: it is of long flat sides (the greatsword's of 100 triangles, a sword's of 80).
Asked for were 6 to 10 on body and clothes, nearer 6, and 2 to 3 on the face, where half is in triangles of 2.1. Of skirts, robes, coats and shirts 6 to 10 in a hundred lies in triangles more than 2.2 times as long as they are broad, of a cape 17.
On cloth and leather each of 3.6 cm and more is parted by its net into three to fourteen, some 2 to 3 cm broad.

At the levels of a game build, everything but the head, half / nine tenths in cm:

| | Level 0 | Level 1 | Level 2 | Level 3 |
|---|---|---|---|---|
| Woman in a robe | 4.8 / 7.7 | 6.1 / 10.1 | 7.9 / 14.0 | 11.1 / 20.3 |
| Man in leather | 4.8 / 7.9 | 6.1 / 10.0 | 8.8 / 15.4 | 13.4 / 21.8 |
| Old man | 5.2 / 8.2 | 6.6 / 10.3 | 8.7 / 14.0 | 12.1 / 20.9 |
| Heavy-set woman | 4.6 / 7.3 | 6.3 / 9.7 | 7.9 / 13.5 | 11.0 / 20.1 |

### Time

Vulkan on the processor (llvmpipe, 4 cores), 1280 × 720, quality `medium`, nothing else running; three runs each of ten
frames, the middle one. The empty scene, with its sky, ground and finish, takes 63 ms of each. A share is of today's look in the same run, the middle one of three; from run to run it goes up and down by 0.05.
The machine was a tenth slower that day's evening than when b6529a9 was measured (the last column but one), on the empty scene too; nothing that costs time was changed between.

| | Inked | Faceted | Share | At b6529a9 | At 178347f |
|---|---|---|---|---|---|
| The woman, whole, level 1 | 98.1 ms | 92.8 ms | 0.90 | 0.89 | 0.88 |
| Her face filling the picture, level 1 | 95.5 ms | 88.5 ms | 0.91 | 0.91 | 0.91 |
| 40 Knights (30 in view), level 2 | 328.2 ms | 219.8 ms | 0.65 | 0.63 | 0.64 |
| 40 Knights (30 in view), level 3 | 239.1 ms | 183.1 ms | 0.77 | 0.76 | 0.77 |

The woman at level 1 takes 0.7 MB for her meshes and next to nothing for pictures of her own, where today's takes 0.6 MB and 5.3 MB; the one picture all are painted from is 0.7 MB.

A processor that draws in software is not a graphics card: these numbers say which way it goes, not how far. **What was measured of
it on a graphics card or a handheld has not come to this page.**

At `medium` today's look does not get level 0 however near somebody is, for the size of its picture; this one does.

## Today's looks

**With the maker, on top of `main` at 9f6ed60** (2026-12-27): props, animals, people, people by chance and parts give the same as that `main`, run with the same Node, 2,107 lines and none differs. C++ and Node are the same in every area of `npm run native` but `deep`, which was not run. The type checker is clean. The whole suite passes (70 files, 1,192 tests).

**On 685fa81** (long hair, dark cloth, plated hands): props, animals, people, people by chance and parts give the same as `main` at d1c2733, run with the same Node, 2,107 lines and none differs. C++ and Node are the same in every area of `npm run native` but `deep`, which was not run: all others on 68b133a, and `facets`, `parts`, `chance`, `people` again on 685fa81. The whole suite passes (65 files, 1,171 tests) and the type checker is clean.

Before that:

They are the same as at the commit this branch started from. The fingerprints of props, animals, people by chance and parts,
and the digest of whole figures, have been compared and not one line differs (3,087 lines). The C++ library was compared with Node area by area
(`npm run native`): at b6529a9 every area said the same, and at fe4a751 and 33fbc3e those that the changes since can reach (`facets` 116 lines, `props` 552; `door` 3,161 and `parts` 932 at fe4a751). `deep` (every garment in every state, 8,519 lines) was run over 33fbc3e to its end: all the same.
The type checker is clean and the whole test suite passes at 33fbc3e (59 files, 1,110 tests).

## Known weak spots

- **Against the references**: by firelight the cloth is darker than the painting's away from the fire (11 of 255 where the robe has 17 from the side); on the robe of sheet 02 the triangles differ a little more (step 7.6 where it has 6.4); less grain by day (above); the man's coat has a smooth
  collar that stands, where his folds open, and fewer studs; the heavy-set woman is slimmer than the one painted, and the
  man's stubble is a tone of the skin, not hair.
- The long end of the robe's sash spreads in a run with the skirt it lies on, and may stand off the knee.
- The buttons of a shirt stand through the bib of `smithapron` like studs, in today's look as well.
- At level 3, close up, hands are few shards, a buckle floats, there is a gap at the robe's left shoulder, and slivers of skin can come
  through cloth. It is made for a crowd.
- The end of a sleeve lies on the back as a piece of its own, a seam in today's look; running, seen close, its edge stands off a little.

## Animals and monsters: what they would take

A page of its own: **[ANIMALS.md](ANIMALS.md)**, a plan with a survey of the 83 kinds and a trial cut of twelve of them. Nothing of it is built. In three lines: a game gets no animals at all yet, in any look, and that comes first; the cut can be used as it is, and horses, sheep, dogs, dragons and fish come out well by it alone;
stripes, spots and nets are smaller than a triangle and have to be made coarser, and feathers and tufts broader at the source. People with horns, tails, wings or claws are people here and come out in the look already.

## Open

- The lists under "Asked for and not begun", at the top.
- Animals: what has to be decided first is at the end of `ANIMALS.md`.
- The name `faceted` is this library's now; the other three libraries need the same one.
