# Seedworld's brief of 2026-12-10, as received

Kept by the Flexoid library session as it came in (a message from the RAIzen session, sent on the owner's word). Answers are in `docs/for-raizen.md`, under "Hands, wardrobe, clips", by the numbers used here. Like the other notes, this file stays on this branch and is not on `main`.

Seedworld (the game that uses Flexoid) asks for hand props, wardrobe pieces and a few clips, with the evidence for each; the owner asked for this so that the game's people have things in their hands and are dressed for their trades.

**Where we are.** The game is baked from `09c4b46` and I am trying `main` at `41ac088` on our people now (the one skin, the arms, the seats and the things through the cast). What I see on our people there follows in a second message. The survey below was made against `41ac088`.

## 1. What makes a prop usable for the game

The game ships people as game builds at level 2 with `bones: 'few'`, opened on the page from packs (`packGame` / `Flexoid.fromGameData`) as live figures in one `Cast`, led from the server (`lead`), or as baked files where a pack is missing. Today every act is played with empty hands: nothing of Flexoid's kept things is ever taken out on our page, and the only things in hands are the game's own generated objects during a hand-over, placed by a rule of thumb.

A prop is usable for us when:

- **Flexoid makes the thing,** in the grip's frame, at a size that fits the hand of the body it is made for, and it survives the game build and the pack (level 2, `'all'`).
- **The clip that uses it says so** (as `HELD` already describes in words): which thing, which hand, from when to when it is in the hand, so the game can show it by name without knowing the clip.
- It is one of three kinds, and we need all three:
  1. **Kept on the body and taken out,** as the canteen is: the thing hangs or sits somewhere, a take clip brings it to the hand, a put clip returns it.
  2. **In the hand only while the work is done** (a broom, a ladle, a spade): nothing is worn; the game asks for "the thing of this clip" when the clip starts and lets it go when it ends. A call that gives the thing for a clip on a built figure would do.
  3. **The scene's own things, taken through the cast.** The game's objects are generated meshes with no handling data. What would help most: a small set of handled kinds (key, sheet of paper, book, bar, cup, bucket, sack, small box) that say how they are held, which the game can put its own mesh under by kind and size.

## 2. Hand props, most wanted first

Counted from 11 scene sheets, 52 things written into 20 people's roles, 46 lines of daily life and 36 act choices. Thin data, but it agrees with itself: the game's worlds are a medieval farming village, a fantasy village, an industrial-age weather station and two future survey outposts, and what people handle is paper, keys, tools and tea.

1. **Ledger or logbook; a loose sheet (letter, slip, log page).** 13 of 36 things scenes give, take or fight over; 8 role things; four of five worlds. Book open on the left hand; a sheet flat, handed over; kept in a coat's inside pocket, a satchel or a pouch. Clips: `Read`, `Write`, `TakeNotes`, `Give`, `Take`.
2. **Pen, pencil, quill.** `Write` and `TakeNotes` have nothing in the fingers. Right-hand pinch; breast pocket, or behind the ear.
3. **Key, and a ring of keys.** The commonest single scene item (12 played, 7 in trials). Pinch; the hip `keys` as a real thing with a carry point, or a pocket. Clips: `PocketTake`/`Put`, `BeltTake`/`Put`, `Give`, `Take`, `Interact`.
4. **Wrench or spanner.** Repair is the commonest act chosen (13 of 36); 4 scene items; also what people hit with. Right fist; a loop on `toolbelt` or the hip `tools`. Clips: `Repair`, `BeltTake`/`Put`, `Attack`.
5. **Cup, mug, tin cup.** 4 role things, tea in two worlds. Round grasp, mouth, level. Clips: `Drink`, `Give`, `Take`.
6. **Clipboard or tally board (a slate for the village).** A role's own mark; counting stock comes up in four doings. Flat on the left hand. Clip: `TakeNotes`.
7. **Pry bar, iron bar.** The commonest improvised weapon in scenes; "prying" in daily life. Two hands to lever, one to strike; not kept. Clip: `Attack`; a lever clip is missing (section 4).
8. **Teapot or kettle.** Two people's roles are tea. Handle, level. A pouring clip is missing.
9. **Pruning shears.** Two roles (orchard, greenhouse); 11 lines of pruning. Right fist; belt or apron. A snipping clip is missing.
10. **Bucket with a bail.** The village well is the middle of one world's story. Hangs from one hand, either way round. A one-hand hanging carry is missing.
11. **Sack of grain.** Two millers, a contested sack. Both arms, or over one shoulder. `Carry`; a shoulder carry is missing.
12. **Basket.** Orchard keeper. Handle in one hand, or both arms. As the bucket.
13. **Datapad or scanner that comes off the hip.** 7 of our people wear the hip `datapad`; it is on your own list. Flat on the left hand, back to the hip. Clips: `TakeNotes`, `BeltTake`/`Put`, `Read`.
14. **Rag.** `Wipe` has nothing under the hand; mechanics wipe bolts. Flat under the hand; back pocket or apron.
15. **Walking stick, shepherd's crook.** Two elders' roles; `cane` swings loose in an exported file. Right hand through the gaits.
16. **Lantern.** Dusk and winter worlds; the hip `lantern` is costume. Hangs from one hand, as the bucket.
17. **Spoon or ladle, with its pot.** For `Stir`.
18. **Spade, broom, kitchen knife, hammer.** The work clips exist and are played empty-handed (`Dig`, `Sweep`, `Slice`, `Hammer`), as `HELD` says.
19. **Hand telescope.** One person's whole manner (a station chief). One hand to the eye; a looking clip is missing.
20. **Bottle or flask.** One role. `Drink`.

If only five can be made: the book and sheet, the pen, the keys, the wrench, the cup.

## 3. Wardrobe

From the 77 configs: variety is good on the outposts (six different tops on six people) and poor in the villages.

1. **Long plain work trousers for historic.** Breeches are on 22 of 33 historic people, 5 of 6 in the farming village.
2. **A cloth head covering for historic women:** kerchief, linen cap, headscarf. 8 of 11 are bare-headed; `coif` is mail.
3. **A plain wool cloak for townsfolk, and `hooded` with the hood down.** A village at the edge of winter has nobody in a cape; an elder whose role says "woollen cloak" got the fur `mantle`.
4. **A shawl.** Written into an elder's role; `scarf` is the nearest.
5. **Industrial-age working clothes offered to historic:** `goggles`, `overalls`, `suspenders`, `coverall`, `workboots` exist under other themes. New pieces that would fit a weather station of that age (my judgement): a clerk's waistcoat, an eyeshade, sleeve garters, a peaked cap, a duster coat. The station's people now wear feathered hats, robes and capelets.
6. **Cold-weather outerwear for scifi.** A cold-season outpost with nobody in outerwear; `parka` is modern and wasteland only.
7. **A dust mask or gaiter worn down at the neck.** Two dust worlds; we keep masks off faces so they can be read.
8. **A smock** for shepherd, miller and farm hand (my judgement).
9. **Historic everyday footwear:** clogs, low work shoes. One village uses two kinds of shoe, another one.
10. **Leather work gloves for historic.** `work` gloves are not tagged historic.
11. **Braids or plaits.** 10 of 13 women in the worlds wear a bun or a ponytail.
12. **Marks of office:** armband, badge, rank patch for scifi; a chain or brooch for historic (my judgement). We have a station chief, a landing-pad officer, a quartermaster and a village elder, and only `lanyard` to mark anyone.
13. **Small marks that tell people apart:** earrings, a cloak pin, a hair ribbon (my judgement).
14. **Shape variants of what exists,** which would add most for least (my judgement): sleeves rolled on `peasant`, `tunic` and `shirt`; `breeches` at full length; `longskirt` hitched or tucked.

## 4. Clips

1. A hanging thing carried in one hand through the gaits (bucket, lantern, basket, kettle); it is on your Not built list.
2. A sack carried over one shoulder.
3. Snipping at chest height (pruning; `Gather` is at the ground).
4. Levering with a bar in two hands.
5. Pouring from a pot into a cup.
6. A handheld device or gauge held up and read.
7. A staff or crook carried through the gaits, and held in an exported file.
8. A draw for the dagger, and keys or a datapad taken from the hip (both on your own list).
9. Looking through a hand telescope.

## 5. Not asked for

Weapons, armour, guns, bows, shields and masks over the face (our fights are bare hands and found things; faces must read). Children's clothes and toys (no world has a child yet). Modern-theme wardrobe (no modern world). Instruments (nobody plays). Set dressing nobody holds (our own object library has it).

## 6. Two requests held since 2026-12-09

The owner's direction is live figures shown at levels by distance on one skeleton. Seedworld does what it can itself for now.

- **One pack that carries several levels for one skeleton,** and a call on the live figure to change which mesh is shown, with kept things, grips and the face following, so the pose carries through. Measured: with `bones: 'few'` the three levels have the same 47 joints, names, order and rest pose and the same 21 face shapes; the inverse bind matrices differ by up to 4.5 mm, so each mesh keeps its own.
- **A cheap far mode for a led performer.** Under 70 px on screen we pose a figure one frame in three and stop its watching and its face (53 to 63 % less script). What we cannot do without you, on 20 led figures:
  - Planting off for one performer: `Performer.settle` sets `this.feet.on = !this.fixed` every frame. Something like `performer.planting = false`; worth 40 to 45 % of a figure's script.
  - Stepping one performer on its own: we call `think` and `settle` (marked internal) and swap `cast.all` around `Cast.update`. A public `performer.update(dt)` or `Cast.update(dt, only)`, with the promise that a larger summed `dt` keeps marks, gaits and moments right.
  - The face off: `Flexoid.update` always calls `expression.update`. Something like `expression.on = false`; 4 to 11 %.
- **A person's own seated clips (`Sit`, `Write`) kept beside its pack,** to lose their first play (below).
- Two things the documents do not say plainly: `Performer.play` turns a looping clip into `stand()` unless `loop: false`; `cast.remove` does not reset the figure.

## 7. The three numbers you asked for, from the handheld

AYN Thor (Adreno 740), Chrome, drawn at 1919 by 925, people packed at level 2 and led at 15 places a second, at `09c4b46`.

- **`Flexoid.fromGameData(unpackGame(bytes))`:** 0.9 to 2.3 ms a person by median, 8.5 to 9.5 ms for the first one of a run; `unpackGame` 0.1 to 0.2 ms.
- **First `play`,** median: `Walk` 2.3 to 3.0 ms with its own clips, 0.4 to 0.5 ms with `clipsFrom`; `Sit` 9.1 to 12.7 ms (worst 21.6) either way, being each body's own bake; `Talk` 7.4 to 8.3 ms own, 0.2 ms shared.
- **Step against the ground at 6, 12 and 20 on screen:** all three held 60 frames a second in a bare scene (median 16.7 ms, worst 17.4); the people cost 1.1, 1.9 and 2.8 ms of script a frame against 0.4, 0.6 and 0.8 ms for baked files; planted feet slide about 13 to 15 cm/s by our rough measure, against 37 to 40 on our baked bodies. Twenty people are shown after 1.1 s, against 2.0 s for baked files.
