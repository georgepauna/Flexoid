# Writing parts

A part is one piece a character can wear in one slot: a jacket, a pair of boots, a quiver, a haircut. It is a `PartDef`, registered at import time, whose `build(c)` draws geometry into named colour channels. `README.md` has the smallest possible example; this is the long version.

## Anatomy of a part

```ts
import { registerPart } from './types';
import { filed } from './worlds';
import { LAYER, INK, strokes, FRONT } from './util';

registerPart({
  id: 'gilet',
  slot: 'top',
  label: 'Padded gilet',
  tags: ['outer', 'open'],                       // what other parts may need to know (see Tags)
  channels: {                                    // every channel is a mesh, a material and a colour the user can change
    main: { label: 'Shell', color: '#3f5a45', kind: 'cloth' },
    lining: { label: 'Lining', color: '#c9772e', kind: 'cloth' },
    metal: { label: 'Zip & snaps', color: '#b9bcc2', kind: 'metal' },
    ink: INK,                                    // drawn seams and folds
  },
  build(c) {
    const torso = c.t.torso;
    c.loft('main', torso, { from: torso.m('belt', -0.02), to: torso.m('collar'), offset: LAYER.outer, lipStart: 0.006, lipEnd: 0.006 });
    if (!c.ragged) { /* hem trim, only while the hem is whole */ }
    strokes(c, 'ink', torso, LAYER.outer + 0.001, [[torso.m('belt'), torso.m('chest'), FRONT, FRONT]]);
  },
  covers: (c) => [{ tube: 'torso', from: c.t.torso.m('belt'), to: c.t.torso.m('shoulder') }],
});
```

- **`id`** is unique within its slot and is what configs store. Never rename a shipped id: saved configs and presets name it.
- **`channels`**: 3–6 meaningfully separate ones per garment (main cloth, panels or trim, straps or leather, hardware, accent or glow, `ink`), with good default colours. `color` may be `@skin`, `@hair` or `@eyes` to follow the character's palette. `kind` chooses the look and the shared texture: `cloth`, `camo` (cloth printed in blotches of three tones of the channel's colour), `stripe` (cloth in hoops of the channel's colour and a blue-black band, 5 cm from band to band, across the length of whatever it is lofted on), `check` (wool in a check of the channel's colour: a broad dark band both ways every 6 cm with a pale thread in it, a thin line between), `braid` (a tablet-woven band: lozenges in a darker shade of the channel's colour, for hems, cuffs and collars; it is drawn small, so lay it on strips of 2 to 6 cm), `denim`, `knit`, `felt`, `straw`, `leather`, `rubber`, `metal`, `mail`, `fur`, `glass` (takes `opacity`), `plastic`, `glow` (emissive), and `skin`, `hair`, `eye` for the body. Drawing into a channel that is not declared throws.
- **`build(c)`** may be called twice for one build (the tear system sometimes asks for a second go), so it must not keep state between calls.
- **`covers(c)`** lists stretches of body tube the part hides completely. The body is not drawn there: fewer triangles, and no skin poking through when the cloth stretches. Tops, bottoms, boots and gloves should always declare them (`torsoCover`, `armCover`, `seatCover`, `legCover`, `bootCovers`, `gloveCovers` do the usual cases). Only claim what is hidden from every angle and in every pose.
- **`hat`** (hats, and masks that cover the head): `{ hair: 'keep' | 'tuck' | 'hide', line?, hidesEars?, band? }`. `tuck` flattens hair under the hat line, `hide` removes it; `band: [from, to]` (head t against `hatLine`) says where something tied round the head draws the hair in, however full it is above and below.
- **Where it belongs**: `...filed('sail europe')` after the slot, in the words of `src/parts/worlds.ts`: its eras (one, several, or a stretch: `medieval-steam`), the culture whose dress it is, and a genre if it is only found in one kind of story. Leave the era out for a part that goes anywhere (hair, an apron), the culture out for what anyone wears (a cloak, a belt, work trousers); a genre (`fantasy`, `horror`) keeps a part out of every world that does not ask for it. What was one tradition's dress and is anybody's now is filed twice, with a bar: `filed('steam machine europe | modern wasteland')`. Tailored western dress from the age of sail to the machine age is `europe`, so that it is not drawn for the south seas; the frontier is `frontier`, and its world takes `europe` as well. Every part states its own filing: there is no table to add to. The six themes (`def.themes`) are filled in from the eras.
- **`about`** and **`walks`**: one plain sentence saying what the part looks like and who would wear it, and the walks of life it suits (`WALKS` in `types.ts`: `labourer`, `townsfolk`, `learned`, `gentry`, `guard`, `rogue`, `traveller`, `performer`). Leave `walks` out for something anyone wears; `[]` means nobody wears it by chance. They are what a tool or a language model reads instead of looking (`describeCatalogue`), so write for a reader who cannot see the part: shape, material, what stands out, then the people. Both live in one table, `src/parts/about.ts`, keyed by slot and id; a part may also carry them itself.

A new part file must be imported from `src/parts/all.ts`. After adding parts, update the table and the counts in `README.md` (`python3 scripts/dev/parts-table.py` prints the table).

## The build context `c`

| | |
|---|---|
| `c.d` | `Dims`: key heights and widths in reference metres |
| `c.t.torso`, `c.tube('arm', side)` … | the body tubes |
| `c.J('LeftHand')` | rest position of a joint |
| `c.m('main')` | the `Sink` of a channel, for the free-standing primitives |
| `c.loft(channel, tube, opts)` | a shell over a tube: the way cloth is drawn. Applies shoulder weights and wear |
| `c.n(cols)` | a column count scaled by the detail setting |
| `c.rigid('Head')` | weights that follow one bone |
| `c.sides((side, sgn, bone) => …)` | run once per side; `sgn` is +1 for the character's left; `bone('Hand')` → `LeftHand` |
| `c.wears(slot)`, `c.has(slot, tag?)` | what else is worn |
| `c.condition`, `c.ragged`, `c.torn`, `c.rand(n)` | wear (see `WEAR.md`) |
| `c.keepHem(limb)`, `c.whole()` | tell the tear system what must stay in one piece |
| `c.hatLine`, `c.hideHair`, `c.hideEars`, `c.hoodUp` | set by the hat, mask or hood being worn |
| `c.memo(key, make)` | a value several parts share in one build, computed once (`topEase`, the scalp) |
| `c.keep(id, place, draw)`, `c.home(id)` | a place the part keeps a thing, and whether the thing is in it (see Keeping a thing) |

**Ask through `c`, and only through `c`.** A character that changes keeps the meshes of every part that did not ask about what changed: the context notes each question a part puts to it (`c.has`, `c.wears`, the hat flags, anything inside a `c.memo`) and `Flexoid` draws the part again when an answer differs. So a shape may depend on the part itself, its condition, the rig, the detail, and whatever it asked `c` about the outfit, and on nothing else: no module-level variable set by another part, no field one part leaves on the context for the next (`c.skirts` is the one there is, and it records itself), no cache keyed by the context (`c.memo` is that cache, and keeps the questions). A part that breaks this looks right when the character is built whole and stale after a swap; the `live changes` tests catch it for the parts they happen to wear.

### `loft` options

`from` / `to` (numbers or functions of theta: necklines, hairlines), `theta: [a, b]` for a partial sweep (an open-front jacket), `offset` (a number or `(k, theta, t) => metres` from the skin; `k` runs 0..1 along the range), `lipStart` / `lipEnd` (fold a free edge inward so cloth looks solid; **also what marks an edge as a hem that can fray**), `warp(p, k, theta, t)` to push points after the fact (a hanging sleeve, a belly), `skin(s, k, theta, t, p)` to adjust weights, `rows` (a density per unit `t`, or a function of `t`), `steps` (exact rows for short bands), `ks` (explicit row positions), `cols`, `flip`, `uv`, `tear` (`false`: never tear this piece; `true`: tear it even in a slot that normally does not).

### Free-standing shapes

From `src/core/prims.ts` and `builder.ts`, each drawing into a `Sink` with a `Skin` (or a function from position to `Skin`): `ball`, `lathe` (a profile turned around an axis), `box`, `cyl`, `sheet`, `sweep` (a round or elliptical section along a path: straps, cords, horns, rims), `addGeometry` (any three.js geometry). `xf(pos, rot, scale)` and `facing(pos, dir, scale, roll)` make the placement matrices.

## Keeping a thing

A part that carries something a hand can take (a sword, a pistol) says where in its definition, `keeps: { hipR: 'pistol' }`, and places it while it builds:

```ts
// the pistol stands in it muzzle down: its +Y (up the grip to the slide) runs forward, its +Z (the barrel) down
const M = c.keep('hipR', { bone: 'Hips', at, y: fwd, z: down, pull: [0, 0, -0.13] }, c.torn ? null : (M) => pistol(c, 'gun', 'grip', M, sk));
holster(c.m('main'), M, sk);   // what is drawn round it, in the same frame
```

- `id` is one of the places in `CARRY_NAMES` (`src/carry.ts`): the hips, the belt front and back, the thighs, the chest, across the back, slung at a side. The word in `keeps` is the kind of thing (`'sword'`, `'pistol'`, `'dagger'`, `'canteen'`): a clip that draws says which kinds it is for, so a new holster works with `DrawPistol` by keeping a `'pistol'` at `hipR` or `thighR`.
- `at` is where the hand takes the thing; `y` and `z` the way the thing's own +Y and +Z point there, in the rest pose. The frame is the one a grip point gives a held thing (+Y along the handle and out past the thumb, +Z the way it faces), so `y` runs down a sheathed blade, and from the butt of a holstered pistol to its slide.
- `pull` is the way out in those axes, in reference metres: what a drawing hand follows. Zeros where the thing is only lifted off.
- `draw(M)` draws the thing in its own frame, `M` putting that frame in its place (the helpers in `things.ts` take it: `pistol`, `holster`, `mouth`, `block`, `bent`). Skin it stiff to `bone`, the bone the carry point is on, and **skin what holds it to the same bone**: a scabbard that swung with the thigh would leave its sword and its carry point behind. Leave `draw` out where the thing is lost (a torn scabbard): the place stays, with `thing: false`.

`c.keep` calls `draw` only while the thing is at home. Worn `filled: false`, or once `flexoid.thing(id)` has made the thing an object of its own, it is not drawn, and the part must look right without it: `c.home(id)` says which, for a mouth that is open either way (`mouth` in `things.ts`) and a strap that only closes over a pistol that is there. The object `thing` gives is this same `draw`, run once more by itself and moved into the thing's frame, one mesh a channel, so the thing needs no second definition; give its channels names that read on their own (`metal`, `grip`).

A game build with a budget for things (levels 1 to 3) thins the thing by itself, at home as well: `c.keep` then runs `draw` into a builder of its own with `c.alone` set, so the blade that only shows out of its scabbard is drawn there too. That blade is how the bake finds the sheath (the surfaces of the part that face it from outside keep their shape), so draw everything of the thing inside `draw`, the hidden end under `if (c.alone)`, and nothing of what holds it.

A part with `keeps` is the one kind that can be worn the other way round (`mirror: true`, or a left-handed character): `Flexoid` builds it as written and mirrors the result, carry points and all. Write it for the right-handed side only, and keep it clear of anything on the other side that is not mirrored with it.

What holds a thing down must have somewhere to go when it is out. The straps round a staff or a crossbow hang open from the strap across the body then (`tied` in `historic.ts`, from the points `baldric` returns): left as loops, they would stand in the air.

A thing that hangs on the belt in plain sight and is lifted off it (the `canteen`, the `radio`, the `flashlight`, the `keys`, the `wrench` and the wrench of the `tools` in `modern.ts`, the first of the `potions` in `historic.ts`) is a kept thing of a kind listed in `HUNG` (`src/carry.ts`), and `BeltTake` / `BeltPut` are its clips whatever it is:

- Keep it at `hipR` or `hipL` on that hip's helper bone (`bone: 'RightHipGear'`, the thing skinned with `c.rigid` of the same bone), so it swings in a gait. What it hangs from, the loop, the clip, the ring, is skinned to the hip (`hung(c, p)`) and stays on the belt when the thing is taken; a strap that goes round the thing is drawn round it while `c.home(id)` and snapped shut on its backing when it is out.
- `at` is where a hand closes round it, `y` its own up and `z: ahead(L)`, the way to the front along the hip: a hand that hangs beside it then lies on its outer face with the thumb forward, and the thing ends top to the front in the fist. `pull` is the few centimetres that free it, up out of a strap or sideways out of a ring.
- The hand of the thing's own side takes it, so such a part is not mirrored for a left-hander (`nearHand`): write it for the side it hangs on.
- A new kind is a word added to `HUNG`; the clips, the hand and the swing follow from that. A clip in which the thing is used is the game's or a new one (`Drink` suits the canteen).
- A thing the library has as a prop (`src/props/`) is drawn from it and not a second time: `drawProp(id, m, sk, (channel) => c.m(…), { hand, worn })` inside the `draw` of `c.keep` puts the prop's geometry into the part's own channels, in the frame `m` and on the skin `sk`. The kept thing is then the prop in the hand as its clip holds it (the `wrench` of `Repair`), wherever on it the hand takes it: `m` moved along the thing takes it higher or lower (`choke` in the `wrench`). `without` leaves a part of the prop out (nobody carries a crossbow with a bolt on it).
- A long thing hangs plumb. The hip's own slope just under the belt (`local(a)`) is right for a hand's breadth, a canteen or a radio; carried down the length of a wrench it stands off like a tail and into the hand that swings past. Give it an `up` of its own, leaned out only as far as the hip under it pushes it, and look at it from behind in `Walk` and `Run`: the arm passes close by anything at the side of a hip, so a long thing goes behind it (the `wrench` is at 222°, and at 234° behind the hammer of the `tools`; `wrenchLoop` is both).
- A flat thing that ends on an open hand (the `datapad` in `scifi.ts`) is a kind of its own, `SLEEVED`: it stands in an open sleeve on `Hips` with its face out and room behind it for the fingers (a padded back that holds it 5 mm off the hip, a rail on the spine side only; it stands as near the hip as that because a running hand passes within a finger's breadth of a slight body's hip), `at` is the prop's own grip point where it stands, so that the palm that comes in behind is under its back, and the sleeve is leant until the hand lies on it within the wrist's range (`npx tsx scripts/dev/limits.ts SlateTake --asked`). It does not swing. It is worn on the side of the hand that does not write, so a left-hander's is mirrored, and the thing that comes out of a mirrored one is made the other way round (`otherWay` in `Flexoid.ts`), because its grip point is not on its middle.

### Pockets, pouches and bags

A place a hand goes into keeps `ITEM` (`'item'`), has no thing of its own, and is placed with the helpers in `src/parts/pockets.ts` instead of `c.keep`:

```ts
keeps: { ...FRONT_POCKETS, ...SEAT_POCKETS },                     // or BREAST_POCKET, BREAST_POCKETS, INSIDE_POCKETS, { pouchR: ITEM }, { sideL: ITEM }
// at the mouth of each drawn pocket: `t` along the torso, `theta` round it, `off` above the body's surface
keepOn(c, { L: 'pocketL', R: 'pocketR' }, 'Hips', c.t.torso, t, theta, off, { lean: [0.12, 0.1] });
```

- `keepIn(c, id, bone, mouth, o)` is the one underneath: `mouth` is the middle of the opening and the way out of the surface there, and a hand goes in along `down`, leaning into the body by `tilt` degrees so that it passes under the cloth, until the middle of its palm is `deep` past the mouth (0 or less for a pouch that only takes the fingers). It turns the point for the hand of `hand` to lie there palm to the body, with the 18° lean of the grip frame taken out, and sets `pull` back along the hand's length. `over` (0..1) is for a mouth no hand goes into flat, a breast pocket or a small pouch on a belly: the hand lies over the mouth instead, along `down` as its arm brings it, turned palm to the ground and a finger's breadth above it, and `pull` goes up and away from the body. The solver hooks the fingers of a hand at such a place (`Pose.hook`), so the clip is the same one.
- `keepAt` picks the place from the side of the body the mouth is on (`{ L: 'pocketL', R: 'pocketR' }`), skips a place the part does not keep or has placed already, takes `lean` (how far the way in leans to the middle and to the front) and `across` (the hand of the other side: a breast pocket, the inside of a coat). `keepOn` is the same at a place on a tube. `breastPocket`, `insidePocket` and `beltPouch` are the ready-made ones; `beltPouch` decides by itself (`acrossTo`): a pouch that takes the fingers only (`deep` 0 or less) has the hand over it on the front of the body and down into it from the side of the hip back.
- Put the mouth where the drawn pocket's opening is, and **below anything that hangs over it**: a tee worn out covers 7 cm below the trouser top, so the trouser pockets sit at the low end of their opening. Skin nothing to it; the point rides on `bone`.
- A part with pockets alone is not flipped for a left-hander (`Flexoid.flips`); it takes `mirror: true`, and not `filled`.
- Look at it with a thing in it: `python3 scripts/dev/clip-spec.py /tmp/p.json PocketTake 0.42,0.74,0.9,1.1,1.6 --kept pocketR:phone --yaw -50`, on the six bodies, and the put with `--has R:phone`.

## Layering

Every garment sits at a fixed distance from the skin, so layers never fight:

| `LAYER` | metres | for |
|---|---|---|
| `under` | 0.004 | underwear, tights, the hand part of gloves |
| `bottom` | 0.008 | trousers, shorts |
| `boot` | 0.0105 | boot shafts and glove cuffs: over trousers, under shirt sleeves |
| `top` | 0.0125 | shirts |
| `outer` | 0.0165 | jackets, hoodies, robes |
| `armor` | 0.027 | plate |

Anything strapped on top asks how far out it has to sit, and gets an answer that depends on what is worn:

- `topLayer(c)`, `frontLayer(c)`, `topEase(c)` (util.ts) – the surface of the top
- `waistGap(c)`, `legGap(c, low)`, `shinGap(c)`, `armGap(c, fore)` (gear.ts) – for belts, thigh rigs, shin guards, bracers. `waistGap` also clears an apron; the apron itself asks with `waistGap(c, false)`
- `sleeveGap(c)` (gloves.ts), `shaftGap` (boots.ts), `gapOf(c)` (hats.ts: over hair, hoods and full-head masks), `topGap`, `shoulderClear` (capes.ts)

Gear must work over every top and bottom **and on bare skin**. If something z-fights (shimmering patches on a sheet), one of the two is not using the gap helpers.

## Tags

Parts never test each other's ids. They read tags:

| Slot | Tag | Means | Read by |
|---|---|---|---|
| top | `sleeves` | long sleeves at shirt thickness | arm gear, gloves |
| top | `thicksleeves` | long sleeves at jacket thickness | arm gear, gloves |
| top | `padded` | an `outer` top that stands off by its filling (a quilted jacket) | whatever lies on the top: straps, bags, belts (`topLayer`) |
| top | `halfsleeves` | sleeves that stop above the elbow | upper-arm gear |
| top | `cropped` | ends above the waist | belts |
| top | `outer` | sits at jacket thickness (`topLayer` answers `LAYER.outer`) | everything worn over a top |
| top | `ease` | hangs loose off the body by the default amount (`topEase`) | neckwear, harnesses |
| top | `open` | worn open down the front | neckwear, harnesses |
| top | `lowneck` | neckline below the collarbone | neckwear |
| top | `skintight`, `fitted` | a second skin; cut close (a tank, a crop top, a dress bodice) | `bustSpan`: how closely the cloth follows a bust |
| top | `skirted` | has skirts or tails below the waist | bottoms, belts, capes, mending patches |
| top | `swept` | open below the waist, with fronts a hand can hold back (`sweep` on its skirt) | the clips that go to a pocket, a holster or a scabbard under them |
| top, bottom | `armor` | plate thickness (`LAYER.armor`) | everything strapped over it, gloves, mending patches |
| bottom | `trousers`, `bulky`, `short` | leg coverage and thickness | leg gear, boots, skirts and tails worn over them |
| bottom | `full` | full in the thigh though not thick all over (knee breeches) | skirts and tails worn over them, which give it the room of `bulky` |
| bottom | `bib` | has a bib and braces, which go on over the top unless that is `skirted` or `armor` | `tuckWaist` (`tuck.ts`), which lays the waist of other trousers flat under a top |
| boots | `tall` | shaft reaches the shin | shin gear, trouser tuck |
| gloves | `cuffed` | cuff over the forearm | bracers, wear |
| gloves | `onhand` | lies on the bare hand and leaves the fingers out (fingerless gloves) | the body: the hand is drawn without the pads, cords and knuckles that would come through it |
| cape, hat | `hood-up` | a raised hood, or a hat with a veil that falls behind | hair (nothing is knotted or let down there), hats |
| neck, cape, hat | `wound` | wound round the neck, or a hood with a collar of its own | the top: its collar lies down under it (`tuck.ts`) |
| legs | `wound`, `over` | wound round the shin over the trousers; worn over them down the whole leg | the bottom: its legs are pressed in under it |
| hat | `closed` | covers the whole face | `CLASHES`: no rigid mask under it |
| hat | `sealed` | closed and tight at the neck | `CLASHES`: no long beard |
| mask | `rigid` | a hard shell over the mouth and nose | `CLASHES` |
| mask | `eyes` | has eye pieces of its own | `CLASHES`: no glasses |
| mask | `wrap` | cloth tight round the jaw | `CLASHES`: no beard on the jaw |
| mask | `drape` | cloth hanging loose from the nose | `CLASHES`: no beard on the cheeks |
| beard | `jaw`, `wide`, `long` | grows on the chin; also on the cheeks; hangs to the chest | `CLASHES` |
| harness | `shoulder` | puts a plate on one shoulder | `CLASHES`: not with a shoulders piece |
| harness | `apron` | an apron hangs from the waist | belts: `waistGap` makes room, so every belt goes on over it |
| top, bottom | `onepiece` | the top and the legs of one suit; the two share an id | `randomPerson`: the top brings its legs, in its colours, and the legs are not picked alone |
| top | `hips` | it clothes the hips itself (a swimsuit) | `validateConfig`: no `briefs` put under it when nothing else is worn below the waist |
| any | `weapon` | is a weapon or carries one (set from the `WEAPONS` table in `about.ts`) | `randomPerson`: only guards, rogues, travellers and gentry go armed; a game that wants an unarmed crowd |

The eight from `closed` to `shoulder` are read by no part: they feed `CLASHES` in `src/parts/clash.ts`, the list of what cannot be worn together (`{ a: [slot, tag?], b: [slot, tag?], drop, why }`). `validateConfig` applies it and `describeCatalogue` reports it. A clash is for two parts that cannot share a body, seen on a sheet; when one part can make room for the other, do that in `build` instead.

Two older spellings survive inside the themed files for their own gap helpers, alongside the shared tags: `longsleeve` (historic.ts) and `sleeved` (modern.ts). New code should read `sleeves` / `thicksleeves`.

A part made another way (`variants`, below) can be another thing to the rest of the outfit: a variant says its own `tags` where they differ, and `c.wears(slot)` and `c.has` are of the part as it is worn (`wornAs` in `types.ts`).

Give a new garment the tags that describe it and the rest of the catalogue treats it correctly. If a part needs to know something no tag says, add a tag (and a row here) rather than an id check.

## Variants

A part that can be made another way says so: `variants: { rolled: { label: 'Sleeves rolled to the elbow', tags?: [...] } }`, and reads `c.variant` in `build` and in `covers` (`null`: as it is). It is asked for as `{ id: 'shirt', variant: 'rolled' }`; a name the part does not offer never reaches the part. A variant is the same piece with the same channels, made otherwise (sleeves rolled, a hem caught up); what needs other channels or another sentence in the catalogue is a part of its own. `tags` are given where the variant is another thing to what else is worn: a rolled shirt carries `halfsleeves` in place of `sleeves`. `from` is the wear level (0 pristine to 3 torn) at which the part is made so of itself, asked or not: the shirt's roll has `from: 2`, so a shirt worn `ragged` is the rolled one in every way, to itself and to the others (`madeAs` in `types.ts` decides, and no part asks `c.ragged` for it).

For rolled sleeves the helpers are in `tops.ts`: `rolled(tags, from?)` is the `variants` entry (it swaps `sleeves` for `halfsleeves`), `rolledTo(c)` where the sleeve then ends, and `sleeveRolls` the roll itself, which a torn sleeve has none of. A test builds every variant (`tests/catalogue.test.ts`, "makes a top another way"); a new one gets its line there and its cells on the part's sheet.

## Sliders on a part

A part can have sliders of its own: `shape: { length: { label, min, max, base, about } }` on the definition, asked for as `{ id, shape: { length: 1.3 } }`. Only what is moved off its `base` is kept, so a part left alone says nothing and builds what it always did. A part reads them from `c.worn[slot].shaped` (`wornAs` puts them there), and so does any other part that asks about it: a hat on hair that is made fuller is made again with it. The catalogue, the check of a config, the page's panel and the cast file take them from the definition.

Hair is the one slot that uses them. `HAIR_SHAPE` has the nine there are, `TUNES` which style offers which (and a base of its own where the cut starts elsewhere: `wave:0`), and `tune(c, 'volume')` reads one. `line` is applied in `hairline`, `volume` to every scalp as it is finished, `locks` and `mess` in `cover`, `comb` and `hangRing`; a style only has to do something itself for what is its own (`length`, `fringe`, `tie`, `part`). A slider at its base must change nothing.

## Who wears it

Three fields say who a part is for. No part reads them: the catalogue hands them to whoever picks (`describeCatalogue`), and the random generators go by them.

- `about` – one sentence: what it looks like and who would wear it.
- `walks` – the walks of life that wear it (`WALKS`). Left out: anyone. `[]`: nobody by chance (the briefs).
- `frame` – `'masculine'` or `'feminine'` where a part is mostly worn on one (a dress, a kilt, heels). `randomPerson` picks it for the other one time in ten.

A part can carry them in its own definition, as the ones in `everyday.ts` do; `about.ts` fills in whatever a definition leaves out from its tables (`ABOUT`, `FRAME`). An everyday thing made with one batch (work gloves, a lanyard, a tool belt) is filed under every era it turns up in. `npx tsx scripts/dev/worlds.ts norse` lists what a world holds, which of it is its own, and a dozen of its people; `npx tsx scripts/dev/walks.ts scifi labourer` lists what a walk of life can wear in a world: a walk with nothing in `top`, `bottom` or `boots` is dressed by `randomPerson` from what anyone in that world wears, and in any other slot goes without.

## Where the helpers are

All helpers in the part files are exported; reuse them before writing a new one, and export your own.

| File | Helpers |
|---|---|
| `util.ts` | `LAYER`, `FRONT`, `BACK`, `band` (a raised band around a tube), `patch` (a puffed panel), `ridge`, `piping` (a cord along a path on a tube), `strokes` / `torsoStrokes` (ink lines; `Stroke = [t0, t1, theta0, theta1]`), `joint` (crease fans at elbow and knee), `creases`, `finer` (extra rows near a joint), `rivets`, `spread`, `near`, `skinAt`, `torsoEase`, `shoulderLift`, `shoulderCaps` (the cloth over a shoulder), `sleeveTube` (a sleeve from the armhole's seam down), `armholeSeam`, `shoulderPoint` (a point on the shoulder cloth, for what crosses it), `seat`, `trouserLegs`, `seatCover`, `legCover`, `underBriefs`, `skirt` (+ `skirtLines`, `pleatLines`, `HIP_LENGTH` for one that ends above the knee, `outsideThighs`), `INK` |
| `tops.ts` | `neckline`, `vneck`, `bodice`, `fitted`, `fittedSleeves`, `sleeves`, `collarTrim`, `placket`, `buttons`, `weltPockets`, `cuffs`, `bodyLines`, `bustLines`, `openFront`, `frontEdges`, `torsoCover`, `armCover`, `rims` (a cord round each armhole) |
| `drape.ts` | `drape(c, gap, arm, from)` (places on cloth laid over both shoulders, by direction from the neck and distance down the cloth; with `from` under about 0.098 the line over an arm starts past the shoulder and runs to the elbow), `drapeSheet`, `drapePhi` |
| `lie.ts` | what hangs (below, "What hangs"): `loop`, `drop`, `drawLoop`, `fallen`, `fall`, `hangs`, `belted`, `dressed` (the trunk as it is dressed, for asking how far out it stands) |
| `floor.ts` | `lay`, `laid`, `crossings`: `Ctx.loft`, `piping` and `strokes` call them, a part seldom does |
| `bottoms.ts` | `outer`, `legLines`, `tailoring`, `buckle` |
| `boots.ts` | `shoe`, `shell`, `upper`, `sole`, `welt`, `lugs`, `treadBars`, `shaft`, `shaftBand`, `collar`, `tongue`, `lacing`, `laceRows`, `buckledStrap`, `pullLoop`, `toeCap`, `heelCounter`, `bootCovers`, and the `*Spec` tables the stock boots are built from |
| `gloves.ts` | `hand`, `digit`, `fingerTube`, `fingerSeams`, `cuff`, `wristStrap`, `gloveCovers`, `sleeveGap` |
| `everyday.ts` | `apron` (a panel hung from the waist, with or without a bib; over a skirt it is cut as a strip of that skirt on the skirt's own grid, read from `c.skirts`, and lifted over a shirt tail), `peak` (a cap's peak) |
| `gear.ts` | placement: `on(tube, t, theta, off)` → a point with its normal, `frame`; shapes: `slab`, `plate`, `ringOn`, `spike`, `pouch`, `strap`, `wrapping`, `jointPad`; assemblies: `belt` (returns a function that places things on it), `plateBuckle`, `sling` + `slingStrap`, `shoulderGuard`, `bracer`, `armBand`, `spikedCuff`, `kneePad`, `shinGuard`, `thighRig`; `mixSkin`, `hipSkin`; the gaps above |
| `back.ts` | `onTorso`, `backScale`, `ribbon`, `buckle`, `baldric`, `slung`, `wing`, `torsoSkin` |
| `hats.ts` | `gapOf`, `lineOf`, `bandFrame`, `brim`, `dome`, `hoop`, `meridian`, `overTop`, `rivets` |
| `hair.ts` | scalp and hairline (`drawScalp`, `hairline`, `tuck`, `underHat`; a `Scalp` with `top` and `bare` leaves the crown bald), `hairOffsetAt` (how thick the hair is at a place), `overHair` (the same for what is stiff or taut: it comes up onto the hair ahead of its edge), `napeAt` (how far the nape stands off the neck), locks and strands (`lock`, `strand`, `curtain`: a sheet hung from the head round the sides and the back, outside the neck and over the top; `from` and `to` draw a band of it as a border, `tail`, `puffs`, `hangLock`); `cover` (rings of locks), `comb`, `slicked`, `parted` (hair in one flow to a tie, or to ends of its own), `curtain` with `lies` and `hangRing` (long hair, laid on the chest and the back), `fall` (where it ends), `plait`, `tail`, `knot`, `clearOf`; the styles built from them are here and in `hairstyles.ts` |
| `glasses.ts` | lens shapes (`ROUND`, `SQUARE`, `WAYFARER`, `AVIATOR`), `fit`, `lens`, `rimPath`, `temple`, `pads`, `wireFrame`, `acetateFrame` |
| `ears.ts` | `lobes(c)` (the ears that wear something: none under what covers them, one for the variants `ONE_EAR`; each with its frame, `P(back, up, out)` in the ear's own outline, the pierced `hole` and the `front` and `behind` of the lobe there), `jewel(sink, reads, draw, rows, cols)`, `EAR_METAL`, `EAR_STONE` |
| `marks.ts` | `skinLines(c, channel, tube, strokes, width)` (lines on the skin from (t, theta) to (t, theta): cut to where the body is bare, a ring round a limb only if the limb is bare there), `skinPatch(c, channel, tube, from, to, theta)` (a patch of paint, left out if anything covers part of it), `bare(c, tube, lo, hi)` (the bare stretches of a tube), `ON_SKIN`. The slot is the last in `SLOTS`, so `c.under` holds every cover; both helpers put their points through `skinForm` (the body's own muscle and bust), which is why a mark does not sink into a chest |
| `neck.ts` | `on`, `strip`, `neckBand` |
| `capes.ts` | `cloak`, `clasp`, `capeSkin`, `backLine`, `calfHem`, `topGap`, `shoulderClear` |
| `wear.ts` | `sewnPatch`, `mend`, `taped`, `ticks` |
| `body/head.ts` | `earFrame(c, sgn)` (where an ear is: its middle, up, out and back, its size `es` and the usual ear's `U`) and `LOBE` (the lobe in the ear's outline); `beforeEyes(builder, rig)` (how far what is drawn stands before each eye: measured for every part as it is built, nothing for a part to declare; what a clip brings to the eye stops there) |
| `body/body.ts` | `faceInfo(c)` (where eyes, nose, mouth and ears are, for masks and glasses; `eyeL` and `eyeR` are at the pupils, on the eye line, and as far apart as the eye sliders and the face's width put them), `finger`, `fingers`, `thumb` |

The quickest way in is to read the two or three stock parts closest to what you are making: tops and bottoms for garments, `gear.ts` for anything strapped on.

## Skinning

- Cloth drawn with `c.loft` takes the tube's weights; on the torso and arms it also gets the shoulder blend, so a sleeve head moves like the skin under it.
- Rigid things follow one bone: `c.rigid('Head')`, `c.rigid('LeftLowerArm')`.
- In between: `skinAt(tube, t)` (the body's weights at a height), `mixSkin(['Hips', 0.6], ['Spine', 0.4])`, `skinMix`, or a function from position to `Skin` for a shape that spans a joint (a long holster, a scabbard).
- Capes and anything that should swing use the four cape bones (`capeSkin`); their motion is solved when clips are baked.
- What hangs by one end goes on the bone it swings on ("What hangs", below).
- Things strapped down at the hip (a holster, a dagger, a satchel) are rigid on `Hips` and do not swing; kept things are on a hip's helper bone (below). A hanging hand can pass through either; keep them compact and outside the hand's arc.
- What a hand moves on its way to something else hangs on a helper bone (`HELPER_BONES` in `src/core/bones.ts`): the hip scabbard is rigid on `LeftHipGear` and its carry point is on that bone too (`bone` in `c.keep`), with the hangers blended from `Hips` to it, so the draw can lay it level. The canteen is on `RightHipGear`, the radio and the flashlight on `LeftHipGear`, and a gait swings whatever is kept on either (`hipSwing`). The back `sword`'s scabbard and its carry point are rigid on `BackGear` (the baldric stays on the body), and `DrawBack` tugs it over the shoulder. `LeftLapel` / `RightLapel` are there for the same use and at rest in every clip until a part hangs something on them and a clip turns it (`tilt` in `draw`, `docs/ANIMATION.md`). What sheathes a thing must still go round it in a game build thinned to a few thousand triangles: keep its wall as wide where the thing is widest as at its rim, and give its closed end one ring, not two close together (the test of a kept thing's own triangles looks from all round). Write for the left bone; a part worn the other way round is mirrored to the right one.
- A top that is open below the waist can have its fronts held back off what is under them. `sweep: 1` on its `skirt()` gives each front's share of the legs to that side's `LeftSkirt` / `RightSkirt`, a bone on the thigh with its pivot on the thigh's own axis: at rest the cloth goes with the leg exactly as without it, and turned about that axis it slides round the thigh to the back instead of standing out like a door. The cloth from a little behind the side seam forward goes whole, and the strip behind that stretches through the leg, out of sight under what has come round. Lines and patches drawn on the skirt take its weights and go with it. The tag `swept` on the part is what makes a clip do it (`underTails` in `src/carry.ts` says for which places and how far). Only what the thighs carry of a front goes to that bone: below the knee a long front stays on `LeftHem` / `RightHem` like the rest of the cloth, so that it hangs from a bent knee. A skirt that is closed in front has nowhere to go: leave it.

### What hangs

Gravity moves it, in every clip and at run time (`src/anim/hang.ts`): a part only says how it lies at rest and which bone it is on. Rest is the body standing in the T-pose with nothing moving; never bend a thing into a pose of its own.

- **Round the neck.** `loop(c, { low, r, heavy })` lets a cord of thickness `r` fall round the neck until its lowest point is `low` (a height, reference metres), over what is worn there: it lies on the collar, the shoulders and the breast, and goes straight from one to the other where it is held off by both. `heavy` is what pulls at the lowest point (a medal makes a V, a string of beads a U); `open` leaves it unjoined (a stethoscope, cables); `pin` fastens it on the shoulders, that far from the middle, instead of at the nape (a chain of office). `drawLoop` draws it with its weights. `drop(c, p, len, r)` hangs a thing of length `len` from a point of it: which way is down there, off the cloth, and which way it faces.
- **From the neck down.** `fallen(c, x, y0, y1, r)` is the line of a strip that starts at one height and ends at another: down the breast, then free of the belly under it. `hangStrip` in `neck.ts` draws one (the tie, the scarf's ends), `fringe` its end.
- **Their weights** are `hangs(c, p)`: with the body at the neck, on `Pendant` down the breast, on `PendantTip` below it.
- **At the belt.** `belted(c, 'BeltFront' | 'LeftBelt' | 'RightBelt', y)` gives the weights of something tied at height `y`; a stiff thing takes `c.rigid` of the bone. The side ones are over the pockets, 47° round from the side: something further back goes on the hip's helper bone or stays rigid. A lifted thigh pushes them up and out, so they lie on the lap of who sits.
- **Over a skirt**, take the point through `overSkirts` (`historic.ts`), or its lower half goes into the flare. In front, keep it to a hand's length even so: at rest one knee is bent and the cloth stands 1 to 2 cm further out before it than in the bind pose, and what hangs plumb goes in there (the chain belt loops its spare end up to the hip for that reason).
- **Hair tied up** takes `tailSkin(c, root, side)` (`hair.ts`): with the head at the tie, swinging from there. Long loose hair and plaits that lie on the breast stay on `hangSkin`.
- **Earrings** are rigid on `LeftEarring` / `RightEarring`, whose joint is the hole in the lobe; studs stay on `Head`.
- Look at it in `Idle`, `Bow` (it has to come off the chest and hang plumb), `Run`, `Sit` and `Crouch`.

## Budget

**Something small worn for itself** (an earring; a nose ring or a brooch would be the same) says so for the builds that thin: draw each piece inside `jewel(sink, reads, draw, rows, cols)` (`ears.ts`), with `reads` how big the whole jewel reads in reference metres and `rows`, `cols` the lines of the piece's plainest solid (the widest row of a turned stone and four or six of its twelve columns; six points of a ring). A level that shows things that size keeps exactly those lines, one that does not leaves the piece out whole (`Sink.small`, `GameOptions.smallest`). Turn such a piece closed at both ends, on its axis, so that what thinning may still take goes to nothing and not to an open cone; give every piece of one jewel the same `reads`, and a lesser one to what should go first (a stud's clasp). Look at it at levels 1 to 3 close on the head and from 3 m (`"dist": 1.7`, a cell 620 px high).

A garment is roughly 3–8k triangles, an accessory 0.3–2.5k; the heaviest tops in the themed batches reach 12–20k and that is too many to repeat. Use `c.n(cols)` for column counts and densities for rows, so the detail setting works.

## A limb missing

`config.missing` takes a leg or a hand away (`src/limbs.ts`). No part has to know: the cutting is done for it.

- `c.stumps` lists where the limbs end (`Stump`: the tube, `t` along it, the centre, direction and radius of the cut, the bone it is on). `c.stump('leg' | 'hand')` gives one or null.
- **Lofts are cut for you.** `Ctx.loft` passes every loft of a part through `trimLoft`: on the cut limb's tube it ends at the stump (as a tear does: the rows past it are gathered at the cut, so `offset(k)` and `warp` keep their shape), nothing is drawn on the foot or the hand tube of that side, and in `top` and `bottom` the cut end is closed with `stumpCap`, the loft's own ring drawn in over the stump as a low dome, so every layer stays inside the next. A hand gone at the `wrist` leaves sleeves alone: only the hand tube goes.
- **Everything else is clipped.** After the tears, `amputate` drops every triangle with a corner on the bones past the cut, or on the limb and more than 8 mm past the cut plane. `boots` lose the whole leg's side and `gloves` the whole arm's, however far up they reach. Cloth that hangs free (`sink.loose`: skirts, tails, cloaks) is left alone, and so are the closed ends (`c.capped`).
- The body leaves the limb out through the same `covers` the clothes use (`stumpCovers`) and closes its own stump in `buildBody`.
- So a part needs to do nothing, as long as what it puts on a limb is **skinned to that limb's bones**. A thing drawn at a shin but weighted to the hips stays in the air.

The slots `falseleg`, `falsehand` and `aid` (`LIMB_SLOTS`, `src/parts/limbs.ts`) are not cut. A false limb starts with `legSite` / `handSite`: the cup over the stump (`socket`, clear of what is worn by `legGap` / `armGap`), with a leg gone above the knee a strut and a hinge at the knee, and the points to build from: `top` under the cup, the `ankle`, the `floor` under it where the sole was. What stands on the floor is stiff on the lower leg and ends at `floor`, close under the ankle, so a leaning shin does not dig it in; a foot (`footShell`) or a hand with fingers (`handShell`) is lofted on the foot's or the hand's own tube and bones. It returns early where nothing is missing, registers with `walks: []`, and calls `c.whole()` (the helpers do).

A walking aid starts with `aidSite`: the hand it is in (`aidHand`: tag `crutch` goes to the side of the missing leg, anything else to the other; `c.mirrored` is the selection's `mirror`) and a frame in which `at(down, in, fwd)` is upright as that hand holds it, with `reach` the way down to the floor. It is stiff on the hand bone. There are two holds (`aidFrame` in `src/limbs.ts`). An aid with a handle is upright **as its hand hangs in `Idle`** (`IDLE_HAND`, measured by `scripts/dev/aid-frame.ts`: measure again if `Idle`'s arms change). One tagged `staff` runs through the fist along the grip's own axis, and is upright in a fist held before the shoulder (`STAFF_HOLD`): `at(-0.4)` is 40 cm over the fist, `at(s.reach)` the floor, and the shaft has to be thin where the fingers close (the `stick` narrows there). The tag is all the animation needs: the clips of whoever has the part are baked with its arm (`docs/ANIMATION.md`, "A walking aid"). Thin bars are drawn with `turned` and `curved`, which mark rows the game build keeps (`sink.frame`): without them level 3 thins a pylon away and leaves its foot in the air; a bar bent in a plane is swept with `up` square to that plane (the crook's hook), or it pinches where it turns through `up`.

## Wear

Every part is built at four wear levels. Read `WEAR.md`; the short version:

- draw cloth with `c.loft` and give free edges a lip, and tops, bottoms and capes fray and tear by themselves
- skip trims that close a hem when it will be torn: `if (!c.ragged) cuffs(…)`
- hard things do not tear: at `c.ragged` and `c.torn` they dent, crack, lose a piece, go dark – chosen with `c.rand(n)` so it is the same every build
- nothing may float or break at any level

## In the realistic style

A part is written once, for the inked look, and the style dial does the rest (`docs/ARCHITECTURE.md`, "The style dial"). Three things make it work: lines go into the `INK` channel (they become seams of the cloth's colour), creases are drawn with `strokes` tapered, as they are by default (they become folds; `taper: false` is a seam), and the channel's `kind` is what the thing is made of (it chooses the weave). The first channel that is not ink is taken for the cloth the seams run in.

## In the faceted style

Nothing has to be done for it: the part is drawn as for a real style and cut down to big triangles (`docs/ARCHITECTURE.md`, "The faceted look"). What helps it there:

- **A channel of its own for what is to be told apart.** Material is told by colour alone, so a strap in the coat's own channel is lost.
- **7 mm across at the least** for what should be seen: a thinner line, a stitch, a cord goes. A stud or a buckle stays as a few triangles.
- **Forms, not lines.** A fold that is only drawn with the pen is gone (all of the `INK` channel, and of a copy of it in another colour, or named for seams, stitches, pleats or crimps, whatever is under 7 mm thick); one that is in the mesh (`bloom`, a bulge) is a row of planes. A `skirt`, a wide sleeve and a `cloak` fall in folds of their own there (`folds.ts`), whatever `pleats` says, but for the knife pleats of a kilt (`sharp`, more than 12, on less than 60 cm of cloth) and what is `stiff`: a part that hangs cloth in another way says so with `sink.hang`, which wants for each corner how far across the folds it is, how far down, and how much of them shows there.
- **A blade is one outline given to `cut`, in a channel of kind `metal`** and with no hole in it: then it is ground in long flat sides by itself (`ground` in `src/props/base.ts`). What lies on it, a groove or an etched line, stands off its flat side as it does in the other looks.
- `c.facet` is there for a part whose form is wrong in it, as `robe` and the bun have it: change how wide or how deep something is, not what it is. A `band` of cloth is a flat bar there; `woundSash` (`nations.ts`) shows how to wind one, dark where a turn goes in under the next (`sink.tones`), with an end that hangs (`sewn`, its rows level as the skirt's are).

Look at it on a sheet with `"style": "faceted"`.

## Checklist

1. `npm run typecheck` is clean.
2. `npx vitest run -t "every <slot>"` passes (valid mesh on every body, and worn out).
3. A contact sheet (see `DEVELOPMENT.md`): three angles, three bodies, `Idle` / `TPose` / an action clip, three wear levels, with the things it must coexist with. Looked at, not just rendered.
4. `npx tsx scripts/dev/stray.ts <slot>/<id>` finds nothing far from the body.
5. Tags, the filing (`filed`: eras, culture, genre), covers and 3–6 channels with sensible defaults are in place; the README table is updated.
   If the part looks at the rest of the outfit: put it on, then change what it looks at with `setPart`, and compare with a fresh build of the same configuration.
   A hood with a cape that lies on the shoulders goes into `CAPED` (`native/src/flexoid_api.cpp` and `native/test/flexoid.ts`), or somebody seen without a head has a hole there.
6. A sentence and the walks of life, in the definition or in `src/parts/about.ts` (`npx vitest run -t "says of every part"` fails without the sentence), a `frame` if it is mostly worn on one, a line in `WEAPONS` if it is one, and a row in `CLASHES` if a sheet shows it cannot be worn with something. A new hair is picked by `randomPerson` like any other part unless `HAIR_ODDS` in `src/random.ts` says who wears it.
7. If it keeps a thing: `keeps`, `c.keep`, and a sheet of it full, empty (`"out": ["hipL"]` on the cell) and through the clip that draws from it on a small, a heavy and a stooped body. If it has a pocket, a pouch or a bag: `keeps` with `ITEM`, a helper from `pockets.ts` at its mouth, and a sheet of the take through it. `npx vitest run -t "things kept on the body"` checks every carrier on every body.
8. For a batch: one or two presets in `src/presets.ts` (or the theme file's `*_PRESETS`) that show it off, filed in `PRESET_GROUPS` (a preset of the Nile, or of anything `historic` but medieval Europe, has its name under its world in `AT` in `src/presets.ts`; the others go to the first world of their theme).

## Pitfalls found the hard way

- A hat or a mask is carried by the jaw where it lies within 12 mm of the skin of the lower face, once the face is made to move (`ARCHITECTURE.md`, The moving face). Draw a chin strap or a cloth mask 1–6 mm off the skin and it follows the chin; keep a rigid shell 3 cm clear of the jaw and it stays rigid. In between it gives a little. Look at a new one with `"face": { "mouth": 1 }` in a sheet cell.
- The hips are not the torso's rings alone either: from the hip joints down the torso tube's `relief` is the trunk and the thighs as one form (`seatRelief`, `src/core/seat.ts`), the same form the skin has. A seat, a skirt's yoke or a belt's hanging end drawn with `loft`, `torso.surf` or `torso.pos` lies on it; `SEAT` tunes how cloth spans the fold under the buttocks and how far it goes under a trouser leg. What is drawn there moves with the thigh by `hipSkin` (`c.hip`), which `loft` applies by itself.
- The bust is not in the torso's rings: it is the torso tube's `relief` (`rig.bust`, `src/core/bust.ts`). Whatever is drawn with `loft`, `torso.surf` or `torso.pos` lies on it without doing anything. Something placed from a ring's radii alone (`torso.ring(t).r`) sits on the chest wall behind it: take the point from `torso.point(ring, theta, out)` instead.
- How closely a piece follows the two forms is `rig.bust.span`, 0 for skin to 1 for a stiff sheet that bridges the hollow between them. `Flexoid` sets it before each part is built, from the worn top's tags (`bustSpan` in `util.ts`): `armor` 1, `outer` 0.65, an ordinary top 0.4, `fitted` 0.25, `skintight` 0.12. A new top only needs the right tag. A part that takes a point on the forms has asked about the top by doing so, and is drawn again when the top changes; one that never comes near them is not. On such a body `c.loft` makes torso cloth finer (about 5% more triangles on the character), so the forms stay round, and finer again from a bust of about 0.65 up (half as fine again in rows and columns from 1 to the slider's top, 10 to 15% more triangles on the character): fuller forms turn more sharply into the hollow between them, and two layers cut by different lines go through each other where their flat faces are wide. A strap or a line of your own that crosses a form needs as many points as that (the flight suit's harness doubles its own on a body with a bust).
- Over a bust, `c.loft` keeps torso cloth as fine at low detail as it is at full, between the fold under the forms and a hand above them: layers lie millimetres apart there, and a shirt cut coarser than the vest over it comes through the vest. The rest of the piece is thinned as usual.
- Cloth that lies close shows the hollow, and ink says so: `bustLines(c, ink, off)` draws the pull lines across it and a curve under each form (`bodyLines` calls it; a top with its own front calls it directly, with `gap` for a placket and `under: false` where a waist seam does that job). Strokes that cross the hollow take `facets: c.facets`, which lays them on the flat faces of the last torso loft instead of on the true surface behind its chords.
- `piping` and `strokes` lie on the cloth the part has drawn before them, but a line that starts on the chest does not find the cloth over the shoulder by itself: one that crosses the shoulder on a lifted garment sinks into it. Keep ink off that zone or add the lift to the offset (`shoulderLift(c)`).
- `bodice` and `Ctx.loft` call their offset with (k, theta, t); a `Fit` is (theta, t). Passed as it is, a `Fit` type-checks and reads the angle as the height: a slab of cloth comes up on a shoulder. Write `(_k, th, tt) => fit(th, tt)`.
- A strap, a plate or a cord on the head lies on `overHair`, not on `hairOffsetAt`: hair starts with a step, and a stiff thing that follows the step is broken in two by it. It also clears the outer end of the brow (`browEnd`), which stands 3 mm out of the head's tube, as `clearHead` does for the arms of glasses.
- What lies over the lower face clears the nose (`noseAt`, `noseClear`) and the lips (`lipsAt`): both stand out of the head's tube, a hooked nose furthest half way up and full lips by up to 7 mm.
- A hat with `hair: 'tuck'` hides the hair above `line`. One that comes lower at the back says how low with `low` (a head t), or hair shows through it there.
- Piping thinner than about 3 mm disappears under the outline pass.
- `brim()` in hats.ts starts at an inner radius of 0.985: a shape function with a fractional power of `r - 1` gives `NaN` there. Clamp.
- `topLayer(c)` reports the standard layer of the top, not the extra thickness of a layered one (a jacket over a shirt front): gear over such tops needs a little more room.
- The leg tube ends in a pole at the ankle. A loft that runs to `t = 1` closes to a point; stop at `leg.m('ankle')`.
- `skirt()` called from a top or a bottom records its shape and the rows and columns it was drawn in, and anything built later reads the list as `c.skirts` (parts are built in `SLOTS` order). Reading it is a question like any other: the reader is drawn again when the top, the bottom or how they hang changes. A panel that must lie on a skirt is drawn as a `range` of that same shape with a little `extra`, not as a shape of its own, or the skirt's flare comes through it.
- A strip of another part's skirt also takes that skirt's grid: pass the entry's `lines` as `on` (`skirt(c, 'main', { ...under.shape, theta, range, extra, on: under.lines })`). Its points then sit on the skirt's own rows and columns, an edge between two of them lies on the flat of the cell and clear of the ridge of the cell's two triangles, and every point takes the bone weights of the cloth under it. Without `on`, two grids of one shape cut through each other as soon as they are coarse (half detail, every game level from 1), and weights taken a few millimetres further out carry a pocket through its apron in a stride. `over` lifts such a strip off the body where something else hangs over the skirt (a shirt tail, a jerkin's hem); the apron uses both.
- At `detail` below 1, `skirt()` does this by itself for a trim of the same part: a call whose `top`, `hem`, `offset`, `flare`, `pleats` and `hemFn` match a skirt the part has already drawn lies on that skirt's lines. At full detail trims keep their own even grid.
- A skirt drawn in part (`range`) is not written down as a skirt worn: what hangs at the hip asks `overSkirts` how far out the skirts stand, and goes into that one. Draw the lowest layer whole, even where another hides it.
- **A beard's `main`** is what whiskers grow out of where hair is hairs (a realistic style). What is plaited, waxed or tied goes in a channel of its own with the same colour (`plait` of the beard in two plaits), and the rest is drawn inside `groomed`.
- A fringe that hangs from the edge of a skirt is a skirt of its own (`fringe`, `fringeFrom` in `americas.ts`) and begins a finger above that edge, no higher: begun further up it comes through the hide in a stride.
- **Small things sewn on a skirt** (mirrors, charms, cowries, a printed ring) go in its `sewn`: `sewn: (at) => { const q = at(theta, v, lift); ball(c.m('mirror'), facing(q.p, q.n, …), q.s, …) }`. `at` gives the place, the outward direction and the weights of the cloth there; anything placed by hand parts from the skirt in the first stride.
- `at` is the cloth as it is drawn, flat between its lines, so 2 to 6 mm of `lift` are enough. A long thing (a string of a net, a braid that climbs a gown in a spiral) needs a point on every line it crosses, each with its own `q.s`: `sweep(sink, qs.map((q) => q.p), …, (_p, f) => qs[Math.round(f * (qs.length - 1))].s, …)`; `edged` in `firstcities.ts` lays a slanting border with its fringe. Equal angles thin out over a flat front: `evenly` there spaces scales and locks by the length of the cloth. A trim made of the skirt's own options (`{ ...shape, range }`) does not sew everything on again.
- **What hangs from a belt over a skirt** (an apron of beads, two long cords) is laid on the skirt with `overCloth(c)`: a place by angle and height on the outermost skirt worn, with its weights, or null where none is worn. On `BeltFront` it stays behind as soon as a leg comes forward, and in `Idle` the front of a long skirt is 7 cm ahead of where it was cut. A stiff thing (a sword, a scabbard) hangs raked back and outward from forward of the hip instead.
- A skirt with a cord or a roll of its own at the waist leaves it out where a belt is worn (`c.has('belt')`): both are at one height, and the belt disappears in it.
- Two layers of one top: the under one needs the smaller offset, or its lining lies on the outer one. A skirt under a top's skirt wants less flare, and the top's more `clear`.
- Nothing under about a centimetre is seen as a thing of its own beside the outline: a bead, a charm or a mirror smaller than that is a black dot. Make them larger and fewer. A bangle wants a radius of 5 mm and 14 mm to the next.
- **No line down the middle of a full skirt**, front or back: between two parted legs the cloth is drawn out, and a line there becomes a strip. Leave out those `near(a, FRONT, 0.12)`.
- What lies in front under a robe (the fan of `dhoti`) is not drawn where the gown over it is closed and hangs lower (`c.skirts`): nobody sees it standing and it comes through in a stride.
- A necklace longer than the breast is a `loop` as far as the collarbones and a `fall` from there down (`flowergarland`): a loop alone stands out at the sides.
- **`full` is for trousers only.** A skirt that says it is tucked into tall boots like a pair of breeches.
- **A skirt over a skirt of its own part** (`feltvest`) is cut on the lines of the one below, with the same shape and an `extra`, and ends with `range`. Two skirts of two cuts come through each other in a stride.
- A stiff flat thing at the hip (a bow case) lies on the skirts as a board would: find how far each of its corners has to stand out (`overSkirts`), and lean the whole of it out along one line. Moved out point by point it follows the skirt's bend and sinks into it between two points.
- A wide belt round the waist of a loose top is laid on `torsoEase`; laid on the body alone its upper half is under the cloth.
- **Wide trousers** are widest where no skirt lies over them: close along the thigh and full from the hem of a tunic down (`baggytrousers`). Fullness that starts at the hip comes through the coat of whoever crouches. Under a long robe they are pressed flat between the legs and behind the knee: multiply the fullness by `hemmedIn(c)`.
- A tear cuts everything that lies on the limb at the height of the hem: a trouser leg that ends in the middle of a winding opens the winding with it. Let the frayed leg run on under the winding into the shoe, and end `covers` where the skin shows between two pieces of cloth.
- Two skirts of one length, a bottom's under a top's, show through each other whatever their cut, on the lap most of all. A long skirt asks `slipFlare(c, hem, flare)` (`util.ts`) what is left of its flare: null under a closed gown that comes down past its hem, and then it is not drawn.
- The front of a `skirt()` comes down on thighs that are lifted under it, with nothing asked of the part. Its front is in three stiff pieces a leg, the thigh's, the knee's (`Bend`, 4 cm either side of the knee) and what hangs below it (`Fall`, which is the hem's bone until the shin goes back under a lifted thigh, and then hangs plumb), and each point shares its weight between its piece's bone and that bone's lap bone (`LAP_BONES`) by how far it stands off the leg at rest, so that a full turn of the lap bones (`LAP_TURN`, about the hip joint) lays it `keep` off the thigh: the offset, the room the trousers under it ask for, and a little more at low detail. A vertex has four bones, which is why the pieces are stiff: the left and the right leg, each with its lap bone, are the four. A strip that lies `on` a skirt takes that skirt's `keep` and the piece of the point under it, so it comes down with it and stays on it; a skirt of another slot that hangs over one (an apron over a dress) keeps 6 mm more than what it lies over. How much a skirt takes of this goes by `stiff` (none from 0.3 up: a plate skirt stands as it is cut), and `sweep` fronts take none: they are a hand's to move.
- `skirt()` keeps clear of bare thighs by default; over trousers pass `clear: 0.03`, or wide trousers poke through in a stride. `clear` is the room a skirt has from 25 cm under the hip joints down, and it comes with the depth: a thigh turns about its joint, so it moves only as far as it is deep under it. At the joints a soft skirt lies 4 mm outside the thighs, plus what the bottom under it asks for with a tag (`trouserRoom`: 1 cm over `trousers`, 2 cm over `bulky` or `full`; the seat behind gets the same). With all of `clear` from the joints down, a coat or a robe stood off the hips as a shelf under its belt. A `stiff` skirt (0.3 and up: tassets, tabs, a hide flap) cannot go with a leg, so it keeps all of its room from the top and stands as far off as the thighs are wide.
- A long closed skirt that is worn over trousers (a robe, a smock, a long skirt) spreads `OWN_THIGH` into its shape: each side then goes with its own thigh soon below the hip. Cloth that lies close and follows late is gone through in a stride.
- A seam drawn with `ridge` moves as the cloth it is sewn to: it takes the weights `Ctx.loft` gives a piece on that tube (`Ctx.held`). Anything else lofted past `Ctx.loft` on a leg, the torso or an arm passes `skin: c.held(tube)` as well, or its end at the hip or the shoulder parts from the cloth when the limb turns: a trouser seam did, and came through a coat as a speck.
- At the shoulder the skin is on bones of its own (`TURN_BONES`; `docs/ARCHITECTURE.md`, "The skin of a shoulder"), and a piece there never names `UpperArm`. What is lofted on the torso or an arm has the right weights from `Ctx.loft` or `c.held(tube)`; a strap on the trunk takes `torsoSkin(c)`, which is the trunk's own weights with the collar bone's share beside the joint (`c.shoulders.trunk`); a rigid piece on top of the shoulder (a pauldron, a pad, an epaulette) mixes `Deltoid` and `Shoulder`, so it rises with a shrug and stays on top when the arm turns about its own length. Fixed on `UpperArm` a thing within 19 cm of the joint turns under the cloth it lies on.
- What stands proud of trousers (a patch pocket, the piping of a pocket's opening, a bib) is left out under a top with a skirt, `c.has('top', 'skirted')`: nothing of it is seen there and 3 mm is enough to come through the cloth in a stride. `tailoring()` does this for its pockets; a carry point stays where it was.
- A skirt that ends between the hips and the knee (a tunic, a gambeson, a hauberk, a short robe) spreads `HIP_LENGTH` into its shape and takes a `flare` of 0.03 to 0.05. It then hangs straight down from the hips, close to the legs. A large `flare`, which grows toward the hem, with the wide `clear` of a full skirt makes such a hem stand off the thighs like a lampshade; a long skirt needs both for the stride, a short one does not. What `HIP_LENGTH` holds goes together: little `clear`; `crease`, a little more room at the top of the thighs, starting 4 cm higher, where a thigh that is lifted or turned out comes through first; a narrow `split`, so that cloth on a thigh goes with that thigh and not half with the other, and a quick `blend` from hips to thigh (the two are `OWN_THIGH`); `seat`, so that the back stays with the hips over the seat of the trousers. `outsideThighs` is that room as a function, for anything that has to repeat a skirt's arithmetic. An apron that hangs free over such a skirt takes the skirt's `crease` (read from `c.skirts`).
- Soles never lift the foot: a platform or a heel is drawn downward and outward, and tall heels show the bare foot from below.
- A garment whose inner layer (a shirt front under a jacket) has its own hem needs `tear: false` on that inner piece, or a hem trim skipped at `c.ragged`; the tear system recovers by rebuilding, but it is cheaper to say so.
- Glow channels do not tear or fade the way cloth does: for "dead" lights at `torn`, draw them in a dark channel instead.
