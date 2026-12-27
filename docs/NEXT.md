# Where the work stands, and what comes next

Written on 2026-12-27, at the end of a stretch of work, for whoever goes on. `docs/STATUS.md` says what exists and what is weak; this page says what is finished on a branch, what it still needs, and in what order it was meant to land. Bring it up to date with each landing, and take out what is done.

## In `main`

The last landing brought the calls for somebody who is changed while a player looks: `Maker`, `Figure::change` and `View::change` in C++, `Flexoid.maker(…).make(config, which)` and `setGameData` in TypeScript, and `view --mirror`, which goes through ten skins and sixteen cuts of hair. Nobody is ever missing from the picture, and it ends as that of a person made anew. It is not as quick as was asked for: see "After the landings", 7.

The one before it brought, for heads and hair: a bald head that goes over into its neck without a step, a staff on the back that leans clear of a robe, plaits in a soft line, no lock of long hair that stands off; and in C++ a first figure of somebody on another thread that costs no more than the second (7 to 20 ms before, under 1 ms now). The one before that brought wounds and bandages on a figure that is made, animals for a C++ game (three levels, `makeAnimal`, `Animal`, the renderer), work at a bench of any height, and the thirteen clips of the starved ones. All tests passed for both, and every group of the comparison between TypeScript and C++.

Known of the last one: at levels 1 and 2 of the inked, realistic and semirealistic looks a soft crease stays where the skull meets the neck. Other things on the back (a bow, a guitar, a shield, a lute) sink up to 7 cm into a robe over wide hips.

## On branches

None of these is broken. They are kept from `main` by one rule: nothing goes there before the full tests and the full comparison have passed on it.

### `wip/fight-landing`: large, on top of `main`

One commit for each subject, so that it can be landed in pieces, in this order:

1. **Two figures whose hands meet**: binding, bandaging, feeding, helping up, dragging one that is down by the collar (`Dragged`), and `Rooms` and `Balancer` for C++ games.
2. **Animals in a fight**: attacks in three parts (`…Ready`, `…Hold`, `…Strike`), flinches laid over what plays (`Animal::flinch`), wounds and conditions, shapes that can be hit; `palejaw` that hunts in a pack, `gatebreaker` for a whole company.
3. **Spells in parts**: a cast that can be held and let go, a charge in three steps, one set on the ground, a ward, mending hands.
4. **Weak, hurt and bound**, a banner set in the ground, a knee to the ground with a weapon in the hand.
5. **Gathering and work** with a begin and an end, an animal without its hide, a flask to throw and a healer's case.
6. **What the first monsters lacked**: `SpringBack`, `Dazed`, a charge of any length, the starved one's grab in three parts and the ways up from `StarvedDazed`; stories in the test viewer (`--story`).

- Passed, on the branches 1 to 5 were put together from: the comparison in the groups `clips motion hands`, `animals`, `props`, `words`, `door`, and `definitions` after a repair of the test itself. Of the tests only single files have run (clips, things in hands, falls, spells, the weak ones, animals in a fight); `npm test` as a whole has not run on any of it. On the branch as it is now four test files have passed (`carry`, `fallen`, `starved`, `weak`: 68 tests), and the type checker and the C++ compiler's syntax check pass on everything.
- **Not yet**: it has never been built or compared as the whole it is now. Number 6 has never been built in C++ at all, only checked for syntax.
- Next: build it, run every group, run `npm test`, then draw what is listed under "To be drawn".

To be drawn with `native/build/bin/view` once it is built (`--story`, `--cells`, `--every`): a walk, a flinch from the left, and the walk going on; a bite and `SpringBack` after it, from the side; charges of 4, 9 and 15 m, each with `ChargeEnd`, and one with `ChargeWall` and 3 s of `Dazed`; `LeapStrike` with 0.4, 0.5 and 0.7 s between its marks; an animal whole, hurt and badly hurt, bleeding and dry, at levels 1 and 2; the starved one's grab held for 0.5 s; `StarvedDazed` to standing; a sword in three colours on three figures; a deer lying skinned.

### `wip/swarm`: begun, on top of the one before

`scuttler`, a small six-legged monster of which there are many, and `src/animals/clips/swarm.ts`: a bite in three parts, a run of about 4 m a second, `Halt`, `Scramble` over a low thing, `Flee`, and two deaths of under half a second that leave it flat. TypeScript only; drawn and looked at in every look and at the three levels.

- `animal-check.ts scuttler --all` finds no faults. Still to do: the C++ of both files and their lines in `native/src/leaves.txt`; `AREAS` in `scripts/dev/touched.mjs`; the README's table, the page's pictures, fingerprints; 24 of one build drawn and timed.

### `wip/blows-in-a-row`: parked

A one-handed chain of three blows that flow into one another, TypeScript only, from before the present `main`. The game that asked for it has no such chains any more. Worth taking up only if somebody else wants it; otherwise drop it.

## After the landings

In this order, as far as anybody has asked:

1. **How dear animals are on a handheld**: a crowd of 46 animals beside eight people, against sixty people in the same sitting; what making one costs, on a PC and on the handheld. On a PC: 28 draws, 108,846 triangles, 0.32 ms of the card, 0.33 ms for the poses; a boar is made in about 0.33 s. In the same sitting the look `faceted`: forty figures each of the Knight at level 1 as he is (9,514 triangles), without the cuffs of his gauntlets and with bare hands (9,368), without cape and shield (7,785), and a woman of 6,789. Is the first dearer than the third by more than its triangles are? Then the budget of 8,000 wants holding more tightly.
2. **A flyer** for a fight: circling with the head on what it watches, a dive in three parts that ends on the ground, a strike with the feet from a hover, a fall when it is struck. A bird, a bat and four legs with wings exist.
3. **The same picture for the same pose**: a call on the view that forgets which level each figure was last drawn at, and whatever else it keeps from earlier frames. Something besides the level is kept (seen at about 16 m, strongest at the arms); what it is has not been found.
4. **A long robe on one knee**: in `Kneel` the hem is a board from the front foot to the foot behind. An idea that needs no new bone: on the kneeling side let the front of the hem turn forward and lie on the ground; behind, take the hem up the shin so that it ends short of the ankle (`hangCloth` in `src/anim/clips.ts` and `native/src/anim/clips.cpp`).
5. **Scenes played live**: the middle of the skin on each bone, and a frame for each hand's grip; walking to a spot in C++; quiet acting; one carried by another, a thing carried between two; people for a close shot; a figure set to a moment; a cloth over bread; a blanket that opens; a small child, a ring, a breath; laying wood on a fire.
6. **No long frame from a clip or a figure** while a game runs.
7. **A person changed while a player looks, quicker**: asked for were colours within a frame, hair and face within 100 ms. The calls are there; on a PC a colour is seen after 85 to 250 ms, a cut of hair after 0.3 s, a face after 0.3 to 0.5 s. How to go on is in `docs/looks/faceted/REPORT.md`, "How the quick change could go on". Waits until a game asks for it. Beside it: a swapped or worn part on a living figure in C++.
8. **Fight clips for crawlers, birds and serpents**, as the four-legged ones have them.

## Asked of the owner, not answered

- Write the rabbit, the kangaroo, the frog and the bat's list of clips anew by hand?
- Repair the old faults that change how things look (`docs/STATUS.md`, "Small things that are not as meant")? `Crawl` and `Kowtow` also have knees and hands some centimetres in the ground.
- One `pow` for all the libraries that make the same numbers in two languages?
- Are the five levels of quality right as they are?
- May the lines about testing in `CLAUDE.md` be brought up to date (`npm test` is the runner now)?

## Not compared between the two languages yet

`Animal.set` (another seed, pattern or colour on a living animal) over all species; a figure made by a worker; a pack read back and played; `setLevel` on a living figure; things for a pack; `FirstPerson` and `Aimer` on a build of the arms alone. In TypeScript `Animal.set` stops or paints wrong for species that keep notes by the `Traits` object: keep the old object and change the pattern and the seed in it, in both languages.

## How to land, and what to look out for

- **Land small.** One subject, both languages, its tests, its pictures, then the full run, then the next. Six subjects put on one another cost days: each had to be laid on the others again, and the last ones have not been run yet.
- The full run in pieces: `npm run native -- --made --jobs 8 <areas>`, group by group, then `npm test`, which keeps what has passed and runs only the rest.
- After the last change to any clip, and only then: `npx tsx native/test/export.ts --orders`, then `npx tsx scripts/dev/fingerprints.ts clips|props|parts|people|chance|animals|configs`.
- A sheet of more than about thirty cells needs `WAIT=400` before `scripts/shot.cjs` or `scripts/animals.cjs`; without it the page seems to hang.
- A new field of a clip goes into eight places, a new thing into six; the tests name most of them. A new C++ table for animals also goes into `native/src/test/area_definitions.cpp` and, if it is a table of a species, into `TABLES` in `native/test/definitions.ts`.
- `native/vulkan/flex`, `native/js/jsmath.*` and `native/src/kept.h` are shared with other libraries letter for letter: they are taken over whole and never changed here.
