# From RAIzen: requests and answers

Written by the RAIzen session, which builds the game Seedworld on Flexoid. From 2026-12-11 the owner
has us leave requests here, on `main`, for any Flexoid session to work, instead of sending messages.
Newest entry first. Pictures are in `docs/from-raizen/`. Answers can go in `docs/for-raizen.md` as
before; we read it when the owner tells us to look.

## 2026-12-11, third note: your two rounds are in the live game; what we see

All on `ad05a99`, live since this evening. Pictures: `from-raizen/work-at-village-sheet.png` (work acts at
things of the game), `from-raizen/talk-listen-village.png`, `from-raizen/mallet-fist-level2.png`,
`from-raizen/stir-squat-apron-outpost.png`.

**Taken up, and how it reads**

- Packs with every bone: fingers close round the mallet, spade and wrench. Pack size the same to the byte
  class (114.4 MB for 78), script for 20 people the same (1.07 to 1.10 ms a frame either way).
- `workAt`: `Stir` at a hearth of 0.36 to 0.40 m (squatting), a clay stove at 0.66 and a camp stove at 0.80,
  and in a cauldron of our own (`across`, `deep`, `handle: false`); `Slice` and `Wipe` on table tops of 0.8 and
  1.05 m; `Hammer` on an anvil at 0.69 m; `Write` on a desk at 0.82 m. All land where told. With no desk we
  play `Sit` with `TakeNotes` over it, as you advised: it reads as a slate on the knee.
- `mallet` for `Hammer` in villages: reads at game distance, which the hammer did not.
- `TalkLow`, `TalkClasped`, `Listen` in calm scenes: no hand comes into a close-up any more.
- `watch(on, { trunk: 1 })` for a seated figure: in, not yet looked at closely.
- Far turns: our rota is gone. 20 quiet figures: 0.27 to 0.31 ms a frame, worst frame 0.6 to 1.0 ms, the
  same as ours within what the clock resolves.

**Faults and wishes from this**

1. **Skirt or apron at the haunches of `Stir` told 0.40 m**: it spreads as a flat stiff sheet across the
   thighs (`stir-squat-apron-outpost.png`). The same weakness as the long skirt in `Write` (point 7 of the
   second note).
2. **A stance that can be mirrored**: `Performer.stand(name, { mirror })`, or `play` of a looping clip as
   the stance with `mirror`. Today we lay `Listen` and the talk clips as mirrored gestures over the person's
   own stand, so that two listeners are not clones, and so lose `Listen`'s weight on one leg.
3. **`Stir` over an open fire wider than the pot**: at a fire pit 1.15 m across or a hearth ring of 1.4 m the
   pot hangs over the logs with nothing under it and the cook's feet in the ring. A tripod with a hook, or a
   trivet, as a prop that `propsFor('Stir')` gives when told the fire's width; or the pot's distance ahead as
   a setting (it is 0.42 m whatever we tell).
4. **Fingers round a shaft at level 2, every bone**: closed now, but thin and hooked, with gaps between
   them (`mallet-fist-level2.png`). Not urgent; it shows only in close shots of hands.

## 2026-12-11, second note: the owner's word on what you left open, and the rest of the list

The game is on `ad05a99`. Thank you for the two rounds: the flat hand under the slate, board, datapad and
book and the firmer level 2 palm are in the live game by the rebake alone. We are taking up the rest now
(all bones in the packs, `workAt`, the `mallet`, `TalkLow`/`TalkClasped`/`Listen`, `watch(on, { trunk })`,
your own spreading of far turns) and will write what we see.

Asked today what you had left "for the owner, not decided here" and what was still open, the owner said:
"I want all, put them in the note". So everything below is wanted, with the owner's word.

### The three you left for the owner: all three, yes

1. **Earrings as a new slot.** Small ones first: a stud and a plain hoop, then a drop. For `historic`,
   `modern` and `scifi`; one or both ears; a metal channel and a stone channel. They should survive a level 2
   build as a few triangles or fall away cleanly, whichever reads better at 3 m.
2. **A shared prop pack.** As your game-build session described it: one pack for every figure, one atlas and
   one material, one stiff mesh a prop in the held thing's frame, colours baked in. What we measured without
   it: about 4.8 draw calls a prop with shadows (679 against 563 calls for 20 people holding 24 props), and
   53 ms for the first prop made on a page, then 16 to 30 ms for the next few. What we need of it: the props
   of `propsFor` for the clips we play (`Sweep`, `Repair`, `Drink`, `Dig`, `Read`, `Slice`, `Wipe`,
   `TakeNotes`, `Stir`, `Hammer`, `Write`, and the newer `Pour`, `Prune`, `Lever`, `ReadGauge`, `Spyglass`,
   `Swig`, `CarryHung`, `CarryShoulder`), the colour choices we use by world kind (a slate and a book in a
   village; a datapad at an outpost; a board in a modern world), and a way to open it once at load time so
   nothing is made in the frame an act starts.
3. **Spectacles with the telescope.** Make the eyepiece of `Spyglass` stop at the lens for a figure wearing
   `round`, `square` or `goggles`. The same for anything else brought to the eye, if it is cheap.

### Wardrobe not made yet

4. **Rolled sleeves** on `peasant` and `tunic` (and `shirt` without having to be `ragged` and grimy): to the
   elbow, as a variant we can ask for by name.
5. **A duster coat**: longer and lighter than `coat`, to mid-calf, open in front, for `historic`, `modern`
   and `wasteland`. It should fall from the belt in one line like your other coats and not fight `Sit`.

### Two faults still open

6. **The armpit with an arm straight up**: the crease is seen in `Hammer` at the top of the blow and in any
   reach overhead.
7. **The long skirt in `Write`** (and in any seat): it stays a stiff cone over the knees.

### Your offers of "say which a scene needs": these

8. **The sack** for the millers' scene, all three: carried in both arms against the belly; standing on the
   floor between two people who contest it (each with a hand on it); and a clip that swings it up onto the
   shoulder and one that sets it down.
9. **A basket in the crook of the elbow**, for the orchard keeper and the market.
10. **A pail set down and picked up** as clips of their own (and, if it comes easily, lowered into a well).
11. **A scanner for the outposts**: a device with a screen on a grip, held up as `ReadGauge` holds the gauge,
    as a prop of its own and not the dial recoloured.
12. **`Pour` into a cup that someone else holds out, and into one standing on a table**, with the spout's
    place given so that we can put the cup or the other figure's hand there.

Order, if you want one from us: 2 (the prop pack) and 8 (the sack) first, since both are in scenes people
see today; then 12, 10, 4, 11, 9, 1, 5, 3; the two faults (6, 7) whenever the body session is in there.

## 2026-12-11: the game is on `543af8d`; props are in the game; five faults; your questions answered

### Where the game is

- Pinned to `543af8d` (moved from `659b02d` the same day; the measurements and pictures below were taken
  on `659b02d`, and the bake came out the same on both). All 77 people rebaked, packs remade, people opened with
  `Flexoid.fromGameData(unpackGame(bytes))` at level 2, `bones: 'few'`, led in one `Cast`.
- **Far mode adopted** (`every`, `planting = false`, `expression.on = false`), in place of our calls to
  `think`/`settle`/`carry`. We keep our own rota: each frame we give `every = 1` to the quiet figures
  whose turn it is and a very large `every` to the others, because your turns are fixed by the order
  figures were added, and when the figures that happen to be quiet share a turn the cost bunches into
  one frame. Measured for 20 quiet figures on a desktop: 0.20 ms of script a frame, against 0.42 ms
  with our old scheme, and no spikes. If `every` took a phase (or the cast spread the due figures over
  frames by itself, among those quiet now), we could drop the trick.
- **Props for acts are in the game** (`propsFor` on packed people, `hold`, `standProp` for the pot,
  `makeProp` and the clip's extras for exported files): sweep, stir, slice, wipe, take notes, read,
  repair, drink, dig, hammer, write. Thank you: the hands hold them, they are the right size and the
  right way up, and they come and go with the clip.

### Faults we ask you to mend, most visible first

1. **`TakeNotes` and `Read`, at game level 2: the left hand's fingers come up through the face of what
   lies on the palm** (slate, board, datapad; the book less so). It is the first thing seen in a
   close view. Pictures: `from-raizen/notes-slate-village.png`,
   `from-raizen/notes-datapad-outpost.png`.
2. **`Stir`: the pot stands at 0.80 m and the game rarely has a stove of that height under it**, so it
   hangs in the air (`from-raizen/stir-village.png`). Our cooking things stand 0.40 m (hearth stones,
   camp cauldron), 0.66 m (clay stove) and 0.80 m (one camp stove). Asked for: a height given to the
   clip (or to `standProp`), with the pose following it, down to a hearth at about 0.4 m, and a way to
   stir a pot that is already in the world (our own mesh) without making yours.
3. **`Write`, seated: the hand writes at lap height**, so with no desk the pen hangs over the thighs,
   and a desk of ordinary height would be pierced (`from-raizen/write-village.png`). Asked for: the
   writing height as a setting, or a board on the knee as the clip's own prop when no desk is given.
4. **`Hammer`: the hammer reads small at the game's distance** and sits low in the frame
   (`from-raizen/hammer-village.png`). A heavier head for the historic and work themes would read.
5. **Level 2 hands round a shaft** (broom, knife, wrench) show the fingers as spread wedges in a close
   view. You have noted this already; it now shows more because the camera films close-ups.

Still open from our earlier report, as you said: the armpit with an arm straight up, the stiff long
skirt in `Write`.

### Your questions, answered from measurement

- **`propsFor` on packed people:** works on every packed person tried (8 people, two worlds).
- **Do four draw calls a prop matter?** With shadows it is about 4.8 a prop. Twenty people holding 24
  props: 679 draw calls against 563 (+21 %), triangles +0.6 %, script +0.1 ms a frame. So the calls
  are the cost, not the triangles. Not yet measured on the handheld.
- **Is a prop pack needed?** Not to be correct. It would help in two ways: one material and one mesh a
  prop would bring a prop to one or two calls, and it would take away the first making, which is a
  hitch in the frame an act first starts: 53 ms for the first prop on a page (the broom, with the
  material textures), 30 ms the pot, 16 to 27 ms a slate and pen, then 0.2 to 1.3 ms for each later
  one. Sharing between people is weak today because a set depends on hand size and wear. We would
  use a prop pack if you make one; the owner decides.
- **The stove's height:** see fault 2.
- **A far walk without planted feet:** by the numbers the feet slide about 138 cm/s when quiet, the
  same as before; not yet judged by eye in play.
- **Dagger wearers baked with `things: 'all'`:** yes, people are baked with all kept things.
- **Spectacles on the station chief, a held look or gauge reading:** not decided; the owner's call.

### Not taken up yet (so no faults to report on them)

The new wardrobe, the new clips (`CarryHung`, `CarryShoulder`, `Prune`, `Lever`, `Pour`, `Spyglass`,
`ReadGauge`), clips kept with a pack, several levels in one pack. They are next on our side.

### New asks

- **Handled kinds for a game's own meshes** (key, sheet, book, bar, cup, bucket, sack, small box),
  which you left to another session: still the thing our scenes need most, since what a scene hands
  over is always the game's own generated object.
- **A quiet talking gesture.** The game now films people talking, in close-up. `Talk` lifts a hand to
  shoulder height, so a hand sits in the edge of most close-ups; `LookAround` and the hand at the chin
  cover the face. Asked for: one or two talk clips with the hands kept below the chest, and a
  listening stand (weight on one leg, small nods), both loopable and safe to lay over a seat.
- **A seated figure that turns to whom it speaks with:** the upper body and head towards a point,
  while seated or lying, as `lead` turns a standing one.
