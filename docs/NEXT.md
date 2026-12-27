# Where the work stands, and what comes next

Written on 2026-12-27, at the end of a stretch of work, for whoever goes on. `docs/STATUS.md` says what exists and what is weak; this page says what is finished on a branch, what it still needs, and in what order it was meant to land. Bring it up to date with each landing, and take out what is done.

## In `main`

The last landing brought the rest of the fight. Two figures whose hands meet, and one who is dragged by the collar (`Dragged`); `Rooms` and `Balancer` for C++ games. Spells in parts: a cast set on the ground, a charge in three steps, a ward, mending hands. The weak, the hurt and the bound up; a banner that stands where it was set; a knee to the ground with the weapon in the hand. Ways into chopping, mining and gathering and out of them, a flask to throw, a healer's case. `SpringBack`, `Dazed` and a charge of any length for those on four legs; the starved one's grab in three parts, and the ways up from the daze. `Faint` was made anew with it, so that it goes over into `Fainted`.

The one before it brought what a hunt needs. `SkinReady`, `Skin` and `SkinEnd` for the person, and `stripped: true` for the animal that lies there. `Animal::flinch` over whatever plays, `Animal::condition` (whole, hurt, badly hurt) and wounds on an animal, attacks in three parts for those on four legs, shapes that can be hit; and with them `palejaw`, which hunts in a pack, and `gatebreaker`, for a whole company.

Before that came the calls for somebody who is changed while a player looks: `Maker`, `Figure::change` and `View::change` in C++, `Flexoid.maker(…).make(config, which)` and `setGameData` in TypeScript, and `view --mirror`, which goes through ten skins and sixteen cuts of hair. Nobody is ever missing from the picture, and it ends as that of a person made anew. It is not as quick as was asked for: see "After the landings", 7.

Before that, for heads and hair: a bald head that goes over into its neck without a step, a staff on the back that leans clear of a robe, plaits in a soft line, no lock of long hair that stands off; and in C++ a first figure of somebody on another thread that costs no more than the second (7 to 20 ms before, under 1 ms now). And before that, wounds and bandages on a figure that is made, animals for a C++ game (three levels, `makeAnimal`, `Animal`, the renderer), work at a bench of any height, and the thirteen clips of the starved ones. All tests passed for both, and every group of the comparison between TypeScript and C++.

Known of the last one: at levels 1 and 2 of the inked, realistic and semirealistic looks a soft crease stays where the skull meets the neck. Other things on the back (a bow, a guitar, a shield, a lute) sink up to 7 cm into a robe over wide hips.

## On branches

None of these is broken. They are kept from `main` by one rule: nothing goes there before the full tests and the full comparison have passed on it.

### `wip/swarm`: begun, on top of the fight as it was before it landed

`scuttler`, a small six-legged monster of which there are many, and `src/animals/clips/swarm.ts`: a bite in three parts, a run of about 4 m a second, `Halt`, `Scramble` over a low thing, `Flee`, and two deaths of under half a second that leave it flat. TypeScript only; drawn and looked at in every look and at the three levels.

- `animal-check.ts scuttler --all` finds no faults. Still to do: the C++ of both files and their lines in `native/src/leaves.txt`; `AREAS` in `scripts/dev/touched.mjs`; the README's table, the page's pictures, fingerprints; 24 of one build drawn and timed.

### `wip/blows-in-a-row`: parked

A one-handed chain of three blows that flow into one another, TypeScript only, from before the present `main`. The game that asked for it has no such chains any more. Worth taking up only if somebody else wants it; otherwise drop it.

## After the landings

In this order, as far as anybody has asked:

1. **What making one animal costs on a handheld.** (On a PC a boar is made in about 0.33 s.) What drawing costs was measured on 2026-12-27, at 1920 × 1080 and medium quality, the whole frame with ground, sky and finish: 46 animals and eight people, all 54 drawn, 6.15 ms of the card and 4.2 ms of the processor; of sixty people the 30 that medium quality draws at the most, all sixty posed, 6.55 and 5.3 ms. The look `faceted` costs less than today's look, and its budget of 8,000 triangles need not be held more tightly (`docs/looks/faceted/REPORT.md`, "What it costs to draw on a handheld").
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
