# Wear: from pristine to torn

Every outfit, and every piece of it, has a condition: `pristine`, `worn`, `ragged` or `torn` (`CONDITIONS` in `src/config.ts`; levels 0–3 in code).

```ts
flexoid.setCondition('ragged');          // the whole outfit
flexoid.setCondition('torn', 'top');     // one piece
flexoid.setCondition(null, 'top');       // that piece follows the outfit again
```

In a config it is `condition` at the top level, and optionally on one part selection: `{ parts: { top: { id: 'jacket', condition: 'torn' } }, condition: 'worn' }`. Hair and beards are always level 0.

Four things change with the level. The first three apply to every part; only the fourth has rules worth knowing when writing parts.

## 1. Colour

`weathered(color, kind, level)` in `src/materials.ts`: cloth loses saturation and takes on dust, leather and plastic do the same more slowly, metal and mail dull toward rust, glow dims. Skin, hair and eyes are untouched, and so are channels that follow the palette (`@skin`, `@hair`).

It is applied to the material colour when the material is made, so the colour a user picks is always the *pristine* colour.

## 2. Texture

`getTextures(kind, wear)` in `src/textures.ts` returns the same inked tile with use drawn on it: scuffs, stains and loose threads on cloth, scratches and rust on metal. There is one tile per kind and level, shared by every material, so wear costs no per-character texture. Glass, glow, skin, hair and eyes have no worn tile.

## 3. Grime

`grime(geometry, K, level, seed)` in `src/core/weather.ts` darkens the vertex colours: stains in hand-sized patches with an edge, a finer spatter, and mud that climbs from the ground up boots and trouser legs. It multiplies into the painted shading and exports with it. The seed is per slot, so the stains differ from piece to piece but are the same on every build.

## 4. Tearing

`src/parts/tear.ts`. From `ragged` on, the free hems of cloth fray into teeth; at `torn` one sleeve and one trouser leg come off short, deep rips run up from the hems, and holes open at a knee, an elbow and over the ribs. The body under a tear is drawn again, so skin shows.

The principle: **a tear belongs to the garment, not to one surface of it.** Every layer the part draws on that limb is cut along the same ragged line, and whatever is sewn onto cloth that is gone – pockets, seams, buttons, cuffs – goes with it. Nothing is left hanging in the air.

### What tears

- Only pieces drawn with `c.loft` on the torso, the arms or the legs.
- Only soft kinds, each with its own readiness (`SOFT`): cloth 1, knit 1, denim 0.9, felt 0.85, straw 0.8, fur 0.6, leather 0.45. Metal, mail, rubber, plastic, glass and glow do not tear.
- Only in the slots `top`, `bottom` and `cape` (`AUTO`), unless a loft passes `tear: true`. A loft with `tear: false` never tears, and `c.whole()` keeps the whole part in one piece.

### How a hem is found

`Ctx.loft` hands every loft to `Tears.draw`. A loft's **free hem** is its lower edge on the torso and its far end on a limb. It becomes a torn edge when:

- that end has a lip (`lipStart` on the torso, `lipEnd` on a limb) – the lip is what says "this is a free edge of cloth",
- the piece is long enough (12 cm on the torso, 7 cm on a limb), so cuffs and bands do not count,
- the limb's hems have not been kept (`c.keepHem('torso' | 'arm' | 'leg')`),
- no edge is already recorded at that height on that tube.

An edge stores where the hem was, how deep the tear goes at each angle (`ragged(seed, cols, rips)`: big bites with small teeth on them and, when torn, a few deep narrow rips), and how far off the body the cloth lies. At `torn`, one arm and one leg (chosen by `c.rand`) lose 20–50% of their length.

Every later loft on the same tube that reaches into a torn hem gets `tearStart` / `tearEnd` and ends at the same line: that is how linings, panels and trims drawn after the main cloth stay with it. **The first long piece decides; draw the main cloth first.**

### Holes

The first long piece (over 20 cm) on each tube decides the holes (`punch`): a knee at `ragged` on one leg, both knees plus a thigh at `torn`, an elbow at `torn`, and one to three over the ribs and back, kept off the centre front where the fastenings are. Holes are cut through every later loft on that tube, and rows are added around them so the grid has an edge to be cut along.

### After the part has drawn

1. `tears.fray(b)` hangs loose threads (thin sweeps) from each torn hem, following the cloth's own offset and warp.
2. `tears.clip(b)` goes through every triangle of the part and removes those whose centre lies on cloth that is gone (`gone(p)`): this is what takes pockets, buttons, ink strokes and straps with the cloth. Hard channels (a buckle, a plate) go only if they sat *on* the torn cloth (within about a centimetre of it), not if they stand over it as armour. Triangles registered with `tears.exempt` (hanging skirts, the threads) are left alone.
3. `tears.exposed()` lists the stretches of body the tears uncover; `uncover` removes them from the part's `covers`, so the skin there is drawn.

### Hanging cloth

Skirts, coat tails and cloaks do not lie on a tube, so they are not cut by `draw`. They ask for `tears.hemRag(channel, cols, n)`: `{ rag(theta), depth, cols }`, a ragged hem up to 4 cm deep when ragged and 13 cm when torn. `skirt()` in util.ts and `cloak()` in capes.ts do this themselves (`whole: true` in `SkirtOpts` opts out). Pieces drawn with the same `n` share one ragged line, so a border follows its skirt.

### The two rebuilds

Two situations cannot be known until the part has been drawn once, so `Flexoid.rebuild` builds the part a second time when the tear system asks:

- **`tears.conflict`** – the part hung a skirt from the body (`skirt()` calls `noteSkirt`) *and* the body's hem tore. A dress would come apart at the waist. Second build: torso hems kept whole, so only the skirt's own hem is ragged.
- **`tears.layered`** – the part has more than one hem on the torso at different heights: a shirt front drawn under a jacket has a hem of its own, and tearing it would cut the jacket in two when the triangles are clipped. `floor` remembers the lowest long soft piece. Second build: only the lowest real hem tears (`hemAt`), or, when even that one has cloth below it, the torso hems are kept.

This is why `build(c)` must be a pure function of `c`.

## What a part has to do

Usually nothing beyond drawing properly:

1. Draw bodies, sleeves and legs with `c.loft`, main cloth first, with `lipStart` / `lipEnd` on free edges.
2. Skip trims that close a hem when the hem will be torn: `if (!c.ragged) cuffs(c, …)`. Ribbing, turn-ups, hem bands and fur trims all read wrong on a ragged edge.
3. Say what must stay whole: `tear: false` on a piece (a yoke, an inner shirt front, the thigh of a padded suit whose knee is a separate loft), `c.keepHem('arm')` for a sleeve sewn to a glove, `c.keepHem('torso')` for a bodice that ends in a waist seam, `c.whole()` for armour.
4. Add touches of your own with `c.rand(n)`, a stable 0..1 number per part and `n`:

   ```ts
   if (c.ragged && c.rand(3) < 0.5) { /* a strap hangs loose */ }
   const lit = !c.torn || c.rand(7) > 0.6;       // dead lights
   c.sides((side) => { if (c.torn && (c.rand(11) < 0.5) === (side === 'L')) return; pauldron(side); });
   ```

   Good ones: a missing button or pauldron, a dented plate, a cracked visor (dark strokes across the glass), a snapped feather or antenna, padding showing, a sole coming away, dead lights, a patch. Hard things do not tear; they dent, chip and lose pieces.
5. Check `ragged` and `torn` on a contact sheet. Nothing may float, and nothing may cut the garment in two.

The `wear` slot is the opposite direction: mends added on top of whatever is worn (`patched`, `stitched`, `taped`, `battered`), which measure the surface under them like gear does, go on bare skin as plasters and bandages, and stay off plate.

## Limits

- Only tops, bottoms and capes tear. Boots, gloves, hats and gear fade, stain and get their own per-part touches.
- Tears follow the body tubes, so cloth that stands far off the body (wide kimono sleeves, flared trousers) tears along a line projected from the tube; the threads follow the cloth's `warp`, the cut does not curve with it.
- A sleeve that tears short on a `ragged` shirt can read as a short sleeve rather than a torn one; the teeth are small at that level by design.
- The condition is baked into geometry: changing it rebuilds the part (colour changes do not).
