# Animals and monsters in the faceted look: a plan

Asked for as a page and not as code (REQUEST.md, item 8). **Nothing of this is in the library.** The picture was made by a script that was thrown away: it takes an animal of the library as it is, cuts its skin and its fur with the same `Cutter` that cuts people, and draws both with a plain light. It says what that alone gives, and what it does not.

![Twelve animals, each as it is and cut: dog, horse, lion, dragon; sheep, parrot, owl, goldfish; tiger, zebra, leopard, giraffe](results/21-animals-a-trial.jpg)

**Since this was written** (2026-12-27, the word of the session that watches this branch): animals for a game are well under way elsewhere, in both languages, and come into `main` with its next landings: a fight set for four legs, a pack hunter in four sizes, a large one on four legs, a wolf. So step 1 below is to be read again against what is in `main` then, and not to be planned anew from here.
What stays this look's own is the rest, and above all **the pattern made for it** (fewer, bigger marks with the cut along their edges) and **feathers and tufts, fewer and broader**.

## In short

1. **Before any look: a game does not get animals at all.** They are drawn on the page and written to files. There is no game build of one, no levels further off, `flexoid.h` does not offer them and the Vulkan renderer draws none, in any style. That is the first piece of work and the largest, and today's looks need it just as much.
2. **The cut can be used as it is.** Plain coats, wool, a dragon's hide, a fish and a parrot come out as animals of this look at once, with 3,400 to 17,000 triangles in place of 30,000 to 72,000.
3. **What is open is the pattern.** Stripes, spots and nets are smaller than a triangle: the leopard loses its spots, the giraffe its net, and the zebra comes out as a piebald. Their pattern has to be made for this look: fewer, bigger marks, with the cut going along their edges.
4. **Feathers and small tufts** have to be fewer and broader where they are drawn, as people's hair is. The owl loses the drawing of its breast, and a dog's ruff is rags.

## What there is

83 kinds in 753 breeds. Triangles of the first breed of each as it is drawn today, the middle one of its plan:

| Plan | Kinds | Triangles, middle (least to most) | of the skin | of fur and feathers | Bones |
|---|---|---|---|---|---|
| on four legs, dragon and griffin among them | 47 | 43,952 (24,592 to 86,260) | 24,440 | 12,188 | 35 to 73 |
| birds | 12 | 69,828 (35,928 to 90,456) | 14,908 | 51,816 | 51 to 81 |
| crawlers | 10 | 40,318 (23,858 to 61,312) | 21,980 | 2,708 | 46 to 86 |
| swimmers | 8 | 27,015 (17,264 to 33,104) | 17,396 | 768 | 26 to 43 |
| with tentacles | 3 | 48,420 | 15,204 | 8,536 | 37 to 85 |
| serpents | 2 | 47,112 | 44,332 | 768 | 41 to 55 |
| the bat | 1 | 52,784 | 11,076 | 29,968 | 59 |

Two eyes are 1,160 triangles, and an animal is 6 to 20 meshes, 11 the middle one. They are 0.07 m (a snail) to 19.8 m (a longneck) long, and all modelled about one unit big.

People with horns, tails, wings or claws are people here, and come out in the look already.

## What the trial gave

Triangles as they are and cut once, to edges of 0.052 of the unit an animal is modelled in on the body and 0.024 on the head (of a dog, 5.2 cm and 2.4):

| | Skin | Fur or feathers | What is seen |
|---|---|---|---|
| Dog | 28,424 → 2,678 | 19,920 → 5,548 | a dog of the look; the ruff is too fine |
| Horse | 35,344 → 3,164 | 8,112 → 4,754 | good; mane and tail are locks still |
| Lion | 36,984 → 3,138 | 17,476 → 9,145 | good; the mane is too many triangles |
| Dragon | 36,092 → 4,152 | 20,412 → 12,815 | good |
| Sheep | 37,104 → 4,060 | – | good: the wool is in the skin |
| Parrot | 16,868 → 1,986 | 54,732 → 5,308 | good: its colours are large patches |
| Owl | 14,568 → 1,936 | 72,480 → 9,342 | the shape is right, the drawing of the feathers is gone |
| Goldfish | 16,628 → 1,372 | 13,872 → 2,075 | good |
| Tiger, zebra, leopard, giraffe | → 6,256, 7,762, 4,122, 4,906 with their fur | | in three colours whose edges were held: the tiger is one, thinly; the other three are not |

The dog carried on to the steps people have further off: skin 1,720, 852 and 494, fur 1,988, 615 and 544. With an eye of some 60 triangles it would be about 4,300, 1,700 and 1,250, well under what a person may have (8,000, 5,000, 3,500).

## The work, piece by piece

**1. A game build of an animal, in today's look** (`src/animals`, `src/game`, `native/src`, `native/include`, `native/vulkan`). A figure's game build goes by its body, its slots and its rig of fixed names. An animal needs the same out of a skeleton of its own: `GameData` with its bones, its clips baked for it, its coat as a picture (it has one), levels 1 to 3 thinned with today's `thin`, and what it wears on it or away.
In C++ all of the drawing is there and is held to Node's (`animals`, 83 lines, and 64 by chance); what is missing is what comes after: a call beside `make`, its levels, its clips as a file, and the renderer taking a skeleton that is not a person's. *Done when a game stands a dog beside a person, near and far, in ink, from C++.*

**2. How big a triangle is.** People have 5 to 6 cm on the clothes and 2 to 3 on the face. If an animal's were a fixed share of its size, as in the trial, a mouse would have 6 mm and an elephant 23 cm, beside a person whose triangles are 6; if they were 6 cm for all, a mouse would be a dice. Proposed is the way between: 5.2 cm times the animal's `scale` (metres to a unit) to the power 0.65. That is 1.3 cm for
a mouse, 3 for a cat, 5 for a dog, 8 for a horse or a lion, 14 for an elephant, 22 for a longneck of 20 m. To be tried beside a person before anything is built on it. Head, paws and ears half of that, as in the trial.

**3. Colour.** A coat is a function that gives the colour of any place (`def.paint`), so a triangle asks for its own, in its middle, and the painted picture falls away with its memory (1,024 × 1,024 for each animal). Tone by chance, turning to the light and the paint inside a triangle are the ones people have; fur is a stuff of its own among them, between hair and cloth, and wool is cloth.

**4. Patterns.** By the source of the kinds 15 have stripes, 27 spots, 16 patches, and some 35 a net of cells (scales, warts, a giraffe's); the cats share their rosettes. Two rules:
- *A mark has to be at least two triangles broad, or it is not there.* Each pattern function takes its size already (`spots(p, size, …)`, `stripes(p, v, gap, …)`), so in this look the size has a floor and the marks get fewer: a leopard of some sixty spots, a zebra of a dozen stripes. That is how the paintings do a small pattern: they draw fewer.
- *The cut goes along the edge of a mark.* The cutter holds a line between two regions already (lips, hems). The paint function has to say which mark a place is of and not only its colour, and the fine mesh is parted where that changes. Where a mark is of scales or warts, which are only drawn, it is left out.

This is the piece that nobody can promise by the numbers: zebra, tiger, leopard and giraffe first, by picture, before the other 79.

**5. Fur, manes and feathers.** `Kit.lock` is called in 291 places in 84 files and `Kit.shag` in 185, and feathers go through `plumage`, `wing` and `tailFan` in `birds.ts`. As with people's hair the change belongs into those five and not into the kinds: asked by this look, they lay fewer, broader and longer locks, over a skin that has the fur's colour. A body feather is then a triangle or two; a wing has its big feathers one by one, each a long flat side with its own tone as a blade has, and the small ones are the cut
skin of the wing. Ruffs, crests and tufts under three triangles go.

**6. Heads.** Lids, lips and the edge of a beak are lines that hold; where they are is known to the flesh (`f.mouth`, `k.eye`, `beak`). An eye is made anew, as people's was: 60 triangles for 580, an iris in shards that glows a little. Nose, teeth, claws, hooves and horns are cut like things in a hand; horns and beaks as a blade is, in a few long sides.

**7. What animals wear** (a collar, a saddle, barding, a hat). It is cloth, leather and metal and goes the way clothes go: narrow things finer, layers lifted clear of each other, hidden ones out. A saddle cloth would have folds as skirts do.

**8. Levels and time.** The steps of people (1.3, 1.6, 1.7 times the size) seem to fit. A budget of its own, less than a person's: 6,000, 3,000 and 1,500 are proposed. What making one would take in C++ is not measured. The cut goes by the number of triangles that go in, and an animal's skin and fur are a third to four fifths of a dressed person's; a bird with 50,000 triangles of feathers would be slow until step 5. What it takes on a handheld nobody can say from here.

**9. The second library, tests, pictures.** Each step in TypeScript and C++ together, with an area of its own beside `animals` in the comparison; a test for each thing that can break (the pattern's marks, no lid sewn shut, no leg joined to another); a sheet of all 83 kinds and one of the breeds with a pattern, looked at from both sides, and in three clips.

## The order

| Step | What a game has after it |
|---|---|
| 1. The game build in today's look | animals at all |
| 2. The cut, sizes, colours, eyes and heads, for plain coats | horses, cattle, sheep, pigs, dogs, bears, dragons, serpents and fish in the look |
| 3. Locks and feathers at the source | manes, ruffs, birds, griffins |
| 4. Patterns, the four hard ones first | tigers, zebras, leopards, giraffes, and the rest |
| 5. What they wear, levels, time | a saddled horse, herds |

Step 1 is by itself the longest; 2 is the shortest, since the cut is there; 3 and 4 are to be judged by eye and will take rounds.

## What has to be decided first

- Whether step 1 is wanted now, for all looks: without it the others can only be seen on the page.
- Which kinds a game needs first. With horse, dog, wolf, cow, sheep and dragon, steps 1 and 2 are enough; with a tiger or an owl they are not.
- Whether patterns may be coarser than in life, as proposed. The other way is to leave a small picture on such animals, a pattern drawn over the flat triangles, which costs its memory and is not what the paintings do.
