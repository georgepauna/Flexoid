# Flexoid

A flexible humanoid for your projects: one rigged, animated character in a hand-inked, comic-book style — heroic proportions, heavy outlines, hatched textures — whose body, face, clothes and gear are all generated from a small JSON description. Parts are real geometry, not texture swaps — boots, gloves, capes, hats, glasses, hair, tops and bottoms all have their own shapes, and all of them re-fit themselves to any body you dial in.

It runs in three.js and exports standard **glTF / GLB** (skinned meshes, one skeleton, materials with inked textures, baked animations), so the same character works in Blender, Unity, Godot, Unreal, Babylon and the web.

```ts
import { Flexoid } from 'flexoid';

const hero = new Flexoid({
  body: { height: 1.84, shoulders: 1.1 },
  colors: { skin: '#d7a27e', hair: '#3a2618' },
  face: { stubble: 'heavy' },
  parts: { hair: 'short', top: 'jacket', bottom: 'jeans', boots: 'combat', glasses: 'aviator' },
});
scene.add(hero.object);
hero.play('Walk');
// every frame:
hero.update(deltaSeconds);
```

## What you get

- **Body** – life-size and heroic: broad shoulders, deep chest, tight waist, oversized hands, forearms and feet at the neutral sliders, with 21 sliders for build, proportions and face on top. Sculpted head with a modelled nose, lips, eye sockets, big readable eyes and ears; drawn muscles; hands with five jointed fingers. Arms, legs and bare feet grow out of the body as one continuous skin: each limb starts exactly where it comes out of the torso and its edge is held by the torso's bones, so shoulders, hips and ankles stay closed and smooth in every pose.
- **Skeleton** – 56 bones with Unity Humanoid names (`Hips`, `LeftUpperArm`, `RightIndexProximal` …), T-pose rest with identity rotations, +Y up, facing +Z, metres. Four extra `Cape` bones drive capes.
- **Parts** – 11 slots, each a swappable piece of geometry with its own colour channels:

  | Slot | Parts |
  |---|---|
  | `hair` | buzz, short, quiff, spiky, bob, long, ponytail, bun, mohawk, afro, pigtails |
  | `beard` | moustache, goatee, full, long, chops |
  | `hat` | cap, beanie, beret, tophat, cowboy, wizard, straw, crown, knight, viking, headband, party, catears |
  | `glasses` | round, square, aviator, shades, visor, monocle, goggles, eyepatch |
  | `top` | tee, longsleeve, tank, crop, hoodie, jacket, vest, coat, plate, robe, tunic, dress |
  | `bottom` | briefs, shorts, jeans, cargo, skirt, longskirt, plate |
  | `boots` | sneakers, ankle, tall, combat, cowboy, sandals, plate, fur, elf |
  | `gloves` | short, long, gauntlets, fingerless, mittens, boxing, bracers |
  | `cape` | classic, capelet, tattered, royal, hooded |
  | `neck` | scarf, tie, bowtie, necklace, bandana |
  | `back` | backpack, quiver, wings, sword, shield |

- **Look** – flat painted colour with pen hatching: one small tiling texture per material kind (cloth, denim, knit, leather, metal, skin, hair …), generated in code and shared between parts. The face has its own painted texture with drawn lines (nose, lips, brows, lashes, optional beard shadow, and as much cheekbone, frown and furrow as `face.lines` asks for). Colours stay plain material colours, so recolouring is instant. `InkRenderer` adds the outlines on screen (see below).
- **Animations** – Idle, Walk, Run, Jump, Wave, Dance, Sit, Attack, Cheer, Bow (plus TPose), exaggerated on purpose and authored procedurally with leg IK and baked per character, so feet stay planted whatever the proportions. Capes swing with the motion; fingers relax, wave and make fists.
- **Export** – `.glb` with meshes, skeleton, textures, tangents and all animation clips.

## Try it

```bash
npm install
```

```bash
npm run dev
```

Opens the **Flexoid Workshop**: pick parts, drag sliders, recolour, preview the animations, switch the ink lines on and off, then download a GLB or copy the character's JSON.

## Use it in three.js

```ts
import { Flexoid, PRESETS, randomConfig, exportGLB } from 'flexoid';

const f = new Flexoid(PRESETS.Biker);        // or randomConfig(seed), or your own config
f.setPart('hat', 'beanie');                  // swap a part
f.setPart('cape', null);                     // take one off
f.setPartColor('top', 'main', '#5a2a2a');    // recolour one channel
f.setBody({ height: 1.9, belly: 0.4 });      // reshape; every worn part re-fits
f.setColor('skin', '#96603f');
f.setFace({ mouth: 'smile', stubble: 'light' });
f.play('Run', { fade: 0.25 });

const json = f.toJSON();                     // the whole character, as plain JSON
const glb = await exportGLB(f);              // ArrayBuffer
```

`three` is a peer dependency (r170 or newer). The character is a `THREE.Group` (`f.object`) containing one `SkinnedMesh` per material channel, named `<slot>_<channel>` (`body_skin`, `hat_main`, `boots_sole` …), all bound to one skeleton (`f.skeleton`, `f.bones.Head` …).

### Ink outlines

The outlines are a screen-space effect, so they work on any mesh in the scene and need no extra geometry. Use `InkRenderer` in place of `renderer.render`:

```ts
import { InkRenderer } from 'flexoid';

const ink = new InkRenderer(renderer, { thickness: 1.1, silhouette: 2, creases: 0.6, valleys: 0.85 });
ink.setSize(width, height);          // again on resize
// every frame:
ink.render(scene, camera);
```

It draws a heavy line round every figure, finer lines where two materials meet or one surface passes in front of another, and lines into hollows (between muscles, in folds). Set `userData.noInk = true` on floors and backdrops. The lines are not part of the exported GLB: in another engine, use its own outline or toon post-process — the textures and shapes carry the rest of the style.

### Config

```ts
interface FlexoidConfig {
  body?: Partial<BodyParams>;   // height, shoulders, chest, waist, hips, bust, belly, arms, legs,
                                // headSize, neckLength, armLength, legLength, hands, feet,
                                // jaw, eyeSize, eyeSpacing, noseSize, earSize, earPoint
  colors?: { skin, hair, eyes, brows, mouth };
  face?: { mouth: 'neutral' | 'smile' | 'frown' | 'open';
           brows: 'soft' | 'thick' | 'angry' | 'worried' | 'none';
           eyes: 'round' | 'tall' | 'sleepy' | 'narrow';
           stubble: 'none' | 'light' | 'heavy';
           lines: 'none' | 'light' | 'heavy' };   // ink drawn into the face: features only … every furrow
  parts?: { [slot]: 'id' | { id, colors?: { [channel]: '#hex' } } | null };
  detail?: number;              // mesh density, 0.6 (low) … 1 … 1.6 (close-ups)
}
```

`BODY_PARAMS` lists every slider with its range; `listParts(slot)` lists the catalogue with each part's channels.

## Export to Blender, Unity, Godot, Unreal

From the workshop, press **Download GLB**. From the command line:

```bash
npm run export -- Biker
```

```bash
npm run export -- my-hero.json hero.glb
```

```bash
npm run export -- --all
```

In your own Node script, import the small polyfill first:

```ts
import 'flexoid/node';
import { Flexoid, exportGLB } from 'flexoid';
const glb = await exportGLB(new Flexoid({ parts: { top: 'hoodie' } }));
```

The file contains the T-pose mesh, the skeleton, every clip as a named animation, and the textures. The mesh is one skinned mesh per material: `body_skin`, `body_head` (the painted face), `body_ear`, `body_earIn` (the shaded bowl of the ear), `body_eye`, then `<slot>_<channel>` for every colour channel of every part worn. Bone names follow Unity's Humanoid convention, so the rig maps automatically in Unity and retargets cleanly elsewhere. Because every outfit shares the same skeleton, you can export several outfits and swap their meshes on one animated rig in your engine.

## Make your own parts

A part is a function that draws into named colour channels. The body is described by "tubes" (torso, head, arms, hands, legs, feet); clothes are shells offset from those tubes, so they inherit the body's shape and skin weights and never poke through:

```ts
import { registerPart, LAYER } from 'flexoid';

registerPart({
  id: 'legwarmers',
  slot: 'boots',
  label: 'Leg warmers',
  channels: { main: { label: 'Wool', color: '#7d3b2c', kind: 'knit' } },
  build(c) {
    c.sides((side) => {
      const leg = c.tube('leg', side);
      c.loft('main', leg, { from: leg.m('calf', -0.04), to: leg.m('ankle'), offset: LAYER.boot, lipStart: 0.004, lipEnd: 0.004 });
    });
  },
});
```

Besides `loft` there are `sweep` (straps, cords, horns), `sheet`, `lathe`, `ball`, `box` and `cyl` for free-standing shapes, each taking a bone (or a weight function) to follow. `kind` picks the material look: `cloth`, `denim`, `knit`, `felt`, `straw`, `leather`, `rubber`, `metal`, `skin`, `hair`, `fur`, `glass`, `plastic`, `eye`, `glow`. Have a look at `src/parts/` for the built-in catalogue.

## Project layout

```
src/core      tubes, mesh builder, skeleton, body parameters, rig
src/body      body, sculpted head, face and eye textures
src/parts     the part catalogue (one file per slot family)
src/anim      pose controls, IK solver, clips, cape solver
src/          Flexoid class, materials, inked textures, ink renderer, export, presets, random
demo/         the Flexoid Workshop customizer
scripts/      command-line export
tests/        catalogue, animation and export checks
```

```bash
npm test
```

```bash
npm run typecheck
```

## Limits worth knowing

- Everything is generated by code: the style is a stylised comic look, not hand-painted concept art, and the hatching is procedural.
- Ink outlines are drawn by `InkRenderer` at render time and do not travel inside the GLB.
- There are no facial bones or blend shapes: expressions are chosen at build time (`face`), not animated.
- Capes are driven by baked bone motion, not live cloth simulation; in an engine you can replace the four `Cape` bones' animation with physics.
