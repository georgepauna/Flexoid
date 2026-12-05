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
- **Parts** – 19 slots and 259 parts, each a swappable piece of geometry with its own colour channels. The catalogue covers four kinds of world: historic and fantasy, the present day, science fiction, and the wasteland the core gear was made for.

  | Slot | Core | Historic & fantasy | Present day | Sci-fi |
  |---|---|---|---|---|
  | `hair` | buzz, short, quiff, spiky, bob, long, ponytail, bun, mohawk, afro, pigtails | – | – | – |
  | `beard` | moustache, goatee, full, long, chops | – | – | – |
  | `hat` | cap, beanie, beret, tophat, cowboy, wizard, straw, crown, knight, viking, headband, party, catears, goggles | tricorn, turban, coif, kettle, circlet, feathered | hardhat, combat, fedora, ushanka, bucket, headphones, bandana, motorcycle | spacehelmet, cyberhelm, pilot, commset |
  | `glasses` | round, square, aviator, shades, visor, monocle, goggles, eyepatch | – | safety | cybervisor, hud, optics |
  | `mask` | – | plague, veil, domino | surgical, bandit, respirator, gasmask, balaclava, hockey | rebreather, facevisor, cybermask |
  | `top` | tee, longsleeve, tank, crop, hoodie, jacket, vest, coat, plate, robe, tunic, dress | gambeson, doublet, hauberk, peasant, kimono | shirt, suit, parka, bomber, labcoat, flannel, hivis | spacesuit, bodysuit, exo, cyberjacket, flightsuit |
  | `bottom` | briefs, shorts, jeans, cargo, skirt, longskirt, plate | breeches, hose, kilt, loincloth | slacks, joggers, overalls | eva, skinsuit, exolegs, techpants |
  | `boots` | sneakers, ankle, tall, combat, cowboy, sandals, plate, fur, elf | buckled, wrapped | oxfords, workboots, hightops, wellies, heels | magboots, sabatons, runner |
  | `gloves` | short, long, gauntlets, fingerless, mittens, boxing, bracers | – | work, tactical, latex | cyberhand, eva, datagloves |
  | `cape` | classic, capelet, tattered, royal, hooded | furcloak | – | – |
  | `neck` | choker, scarf, tie, bowtie, necklace, bandana | amulet, jabot, gorget, torc | dogtags, lanyard, shemagh | techcollar, hoses |
  | `shoulders` | – | pauldrons, mantle, epaulettes | pads, tire | powerpads, launcher, cowl |
  | `back` | backpack, quiver, wings, sword, shield | bedroll, bow, staff, lute, axe | rifle, messenger, skateboard, duffel, guitar | jetpack, tanks, powerpack, antenna, carbine |
  | `belt` | utility, gunbelt, wrap, heavy | sash, swordbelt | toolbelt, dress | techbelt |
  | `hip` | – | scabbard, dagger, pouches, potions, lantern, horn | holster, radio, canteen, tools, flashlight, fannypack, keys | blaster, cells, datapad, grenades |
  | `harness` | bandolier, straps, guard | baldric | platecarrier, suspenders | core, exoframe |
  | `arms` | wraps, bracer, spiked, pads, rig | vambraces | watch, smartband, elbowpads | wristcomp, exoarms, shieldgen |
  | `legs` | kneepads, shinguards, thighrig, wraps, scavenger | greaves | kneebraces | exostruts, thrusters |
  | `wear` | patched, stitched, taped, battered | – | – | – |

  `mask` goes on the face, `shoulders` over the top, `hip` hangs from the belt (or brings a strap of its own). Gear (`belt`, `harness`, `arms`, `legs`, `shoulders`, `hip`) is strapped on over the clothes and measures what is worn under it, so any piece goes with any outfit; `wear` is the mending a hard life leaves behind (patches, stitches, tape), and where there is no cloth the same mends go on the skin.

  Every part carries the **themes** it belongs in (`historic`, `modern`, `scifi`, `wasteland`; a tee is at home in two, hair in all of them). `listParts(slot, theme)` narrows the catalogue to one world and `randomConfig(seed, { theme })` dresses a random character from it.

- **Look** – inked and hand-painted, after the comic-book games: flat colour brushed on in visible washes, black pen hatching, and shading that is painted rather than lit. Every mesh carries baked vertex colours (`COLOR_0` in the export): creases, the undersides of forms and the contact shadows between pieces (under the chin, inside a collar, beneath a belt or a pauldron) are darkened and cooled, so the figure keeps its drawn look under flat lighting in any engine. One small tiling texture per material kind (cloth, denim, knit, leather, metal, skin, hair …) is generated in code and shared between parts. The face has its own painted texture with brush-pen lines: heavy lashes, solid brows, the nose and its wing, lips, optional beard shadow, and as much cheekbone, frown and furrow as `face.lines` asks for. Colours stay plain material colours, so recolouring is instant. Light it flat: a bright environment and a weak key light suit it better than a strong sun. `InkRenderer` adds the outlines on screen (see below).
- **Presets** – 42 ready-made characters in `PRESETS`, listed by world in `PRESET_GROUPS`:
  - wasteland: `Outlaw`, `Scrapper`, `Bruiser`, `Gunslinger`, `Mechanic`, `Nomad`
  - present day: `Street`, `Biker`, `Detective`, `Athlete`, `Hiker`, `Boxer`, `Cowboy`, `Office Worker`, `Agent`, `Builder`, `Operator`, `Scientist`, `Survivor`, `Farmhand`, `Courier`, `Marauder`, `Rider`
  - historic and fantasy: `Adventurer`, `Wizard`, `Knight`, `Royal`, `Viking`, `Ranger`, `Orc`, `Woodsman`, `Footman`, `Duelist`, `Reaver`, `PlagueDoctor`, `Caravaneer`
  - sci-fi: `Astronaut`, `Trooper`, `Netrunner`, `Pilot`, `Cyborg`, `Salvager`

  `randomConfig(seed)` makes more.
- **Animations** – 117 clips, enough to cover most kinds of game: standing about, eight-way movement and turning, traversal (jump, roll, crawl, swim, ledges, ladders), conversation, feelings, handling things, tool work, melee from guard to knockdown and back up, and pistols, rifles, bows and spells (the list is under [Animations](#animations)). They are exaggerated on purpose, authored procedurally with leg and arm IK and baked per character, so feet stay planted and hands land on the chin, the knee or the floor whatever the proportions. Capes swing with the motion; fingers relax, point and make fists.
- **Export** – `.glb` with meshes, skeleton, textures, tangents and the animation clips you pick (all of them by default).
- **A build for games** – the same character as one mesh with one texture, at four levels of detail: from the full build baked whole for close-ups down to 2,500 triangles for a crowd, what clothes cover left out, and clips that can be shared between bodies: see [For games](#for-games-one-mesh-one-texture).

## Try it

```bash
npm install
```

```bash
npm run dev
```

Opens the **Flexoid Workshop**: pick parts, drag sliders, recolour, preview the animations, switch the ink lines on and off, look at the character as the full build or as any level of the game build (*Build*), then download a GLB of what is shown or copy the character's JSON.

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

Changes are live. A change draws again only the pieces it touches: the rest of the meshes, the skeleton and the clip playing stay as they are, and the shadows the pieces cast on each other are laid again over all of them. On a fully geared character a colour costs nothing, a hat or a belt 20–50 ms, gloves or boots 50–120 ms, a coat 0.2–0.3 s (everything strapped over it moves with it), and the body sliders or the condition of the whole outfit, which touch everything, 0.3–0.4 s.

### Animations

| Group | Clips |
| --- | --- |
| Basics | `Idle` `Sit` `Crouch` `Kneel` `Sleep` `SitGround` `Lean` `ArmsCrossed` `HandsOnHips` `Wait` `Stretch` `Meditate` (and `TPose`) |
| Move | `Walk` `Run` `Sprint` `Sneak` `WalkBack` `StrafeLeft` `StrafeRight` `TurnLeft` `TurnRight` `Push` `Pull` `Carry` `Limp` `Shamble` |
| Traverse | `Jump` `Fall` `Land` `Dodge` `Roll` `Slide` `Vault` `Flip` `Crawl` `Climb` `Hang` `Mantle` `Swim` `Tread` `Fly` |
| Talk | `Wave` `Bow` `Talk` `Nod` `ShakeHead` `Shrug` `Point` `Clap` `Salute` `ThumbsUp` `Beckon` `Halt` `Handshake` `HighFive` `Phone` |
| Feel | `Dance` `Cheer` `Think` `LookAround` `Laugh` `Sad` `Angry` `Startled` `Cry` `Facepalm` `Yawn` `Scared` `Shiver` `Tired` `Flex` `Taunt` `Defeat` |
| Act | `PickUp` `Interact` `Give` `Drink` `Throw` `Eat` `Read` `Type` `Catch` `Search` `Drive` `Ride` |
| Work | `Chop` `Mine` `Dig` `Hammer` `Fish` `Gather` `Water` |
| Fight | `Attack` `Guard` `Punch` `Kick` `Uppercut` `Roundhouse` `Slash` `Stab` `Smash` `Block` `Parry` `Hit` `Stunned` `Knockdown` `GetUp` `Die` |
| Ranged | `Cast` `Channel` `Summon` `Shoot` `AimPistol` `FirePistol` `AimRifle` `FireRifle` `Reload` |

```ts
import { Flexoid, CLIP_INFO, CLIP_GROUPS } from 'flexoid';

Flexoid.animations;            // every clip name
CLIP_INFO.Sneak;               // { label, group: 'Move', duration, loop: true, speed: 0.63 }
CLIP_INFO.StrafeLeft;          // { …, speed: 0.77, heading: 90 }
f.play('PickUp', { fade: 0.2 });
await exportGLB(f, { animations: ['Idle', 'Walk', 'Run', 'Talk', 'PickUp'] });   // only the ones you need
```

Every clip plays on the spot, and `CLIP_INFO` says how the character should travel while it does, so that the feet do not slide. All distances are for a 1.75 m figure; scale them with the character's height.

| Field | Meaning | Clips |
| --- | --- | --- |
| `speed` | Move the character at this many metres a second while the clip plays. | the gaits, and `Roll` `Slide` `Vault` `Crawl` `Swim` `Fly` `Ride` |
| `heading` | Direction of that travel, in degrees from straight ahead: 90 is the character's left, 180 backwards. | `StrafeLeft` `StrafeRight` `WalkBack` `Pull` |
| `turn` | Turn the character by this many degrees, evenly, over the clip (positive is to its left). | `TurnLeft` `TurnRight` |
| `ends` | Where the clip leaves the body, `[left, up, forward]` in metres: move the character there when it finishes. | `Mantle` |
| `holds` | A one-shot that does not come back to standing; it stays in its last pose. | `Die` `Knockdown` `Defeat` |

Looping clips loop cleanly. One-shots start and end standing, with three kinds of exception: the ones that `holds`, `GetUp` (which starts flat on the back, exactly where `Knockdown` and `Die` end), and the pieces of a longer move: `Fall` is an airborne loop to play between `Jump` and `Land`, `Hang` a loop on a ledge that `Mantle` climbs up from, `Punch`, `Uppercut` and `Parry` start and end in `Guard`, and the `Aim…` loops are what `Fire…` and `Reload` start and end in. `Climb` is a ladder climb in place. `FireRifle` is one round and loops, so hold it for a burst.

Nothing is held in the hands: tools, weapons, phones, steering wheels and mounts are yours to attach (to `RightHand`, `LeftHand`, or under the character), and the clips are posed so that they fit. `Slash`, `Stab`, `Parry` and `Attack` use the right hand, `Smash`, `Chop`, `Mine`, `Dig` and the rifle clips both, and `Shoot` holds a bow in the left.

A clip is a function that poses the figure at a time: hips, spine, head, arms by angle, feet by position (the legs are solved), fingers by curl. A hand can also be sent to a point in the frame of the chest, head, hips, body or the floor with `pose.reach('R', { at: [x, y, z], space: 'head' })`, and the arm is solved to put the wrist there. A foot that leaves the ground for good (a kick, a swim stroke, a crawl) is marked `free`, so it turns with its own ankle instead of being held flat to the floor. The clips are in `src/anim`: `clips.ts` (the basics and the bake), `story.ts` (adventure and conversation), `moves.ts` (locomotion and traversal), `social.ts` (gestures, feelings, everyday and tool work) and `combat.ts` (melee and ranged). They are the place to read how the built-in ones are made and to add your own.

Clips are sampled at 30 frames a second and then thinned: a key is dropped when a player interpolating between its neighbours would land within a tenth of a degree of it. `bakeClip(name, rig, 0)` keeps every frame, and a larger number makes smaller files.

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

It draws a heavy line round every figure, finer lines where two materials meet or one surface passes in front of another, and lines into hollows (between muscles, in folds). Set `userData.noInk = true` on floors and backdrops. A mesh that holds several surfaces (a game build, a merged export) says which is which with a number per vertex, the attribute `inkId`, and gets the same lines between them; `InkRenderer` reads it from a loaded file too. The lines themselves are not part of the exported GLB: in another engine, use its own outline or toon post-process — the textures and shapes carry the rest of the style.

### Config

```ts
interface FlexoidConfig {
  body?: Partial<BodyParams>;   // height, shoulders, chest, waist, hips, bust, belly, arms, legs,
                                // headSize, neckLength, armLength, legLength, hands, feet,
                                // jaw, eyeSize, eyeSpacing, noseSize, earSize, earPoint
  colors?: { skin, hair, eyes, brows, mouth };
  face?: { mouth: 'neutral' | 'smile' | 'frown' | 'open';
           brows: 'soft' | 'thin' | 'thick' | 'angry' | 'worried' | 'none';
           eyes: 'round' | 'tall' | 'sleepy' | 'narrow';
           stubble: 'none' | 'light' | 'heavy';
           lines: 'none' | 'light' | 'heavy' };   // ink drawn into the face: features only … every furrow
  parts?: { [slot]: 'id' | { id, colors?: { [channel]: '#hex' }, condition? } | null };
  condition?: 'pristine' | 'worn' | 'ragged' | 'torn';   // how used the outfit is; a part can override it
  detail?: number;              // mesh density, 0.6 (low) … 1 … 1.6 (close-ups)
}
```

`BODY_PARAMS` lists every slider with its range; `listParts(slot)` lists the catalogue with each part's channels and themes, and `listParts(slot, 'scifi')` only the parts that belong in one kind of world (`THEMES`, `THEME_LABELS`).

### Wear: pristine to torn

Every piece comes in four conditions, set for the whole outfit (`condition`, `hero.setCondition('ragged')`) or for one piece (`{ id: 'jeans', condition: 'torn' }`, `hero.setCondition('torn', 'bottom')`):

| Condition | Colour and surface | Shape |
|---|---|---|
| `pristine` | as picked, clean | whole |
| `worn` | a little faded and dusty, first scuffs and stains | whole |
| `ragged` | faded, stained, mud up the legs; scratched and rusting metal, dimmer lights | hems frayed into teeth with loose threads, trims partly gone, a hole at a knee or over the ribs |
| `torn` | dull and filthy; rust, dead-looking lights, cloudy glass | a sleeve and a trouser leg torn off short, deep rips in every hem, holes at knees, elbows and across the body, skirts and cloaks in tatters |

The fading is a change of the material colour, so a worn piece still recolours instantly; scuffs, stains and rust come from a second set of the shared textures (one per kind and level), and dirt is painted into the vertex colours on top of the shading. Tears are real geometry: the cloth ends at the torn line, every layer of the garment is cut along it, the seams, pockets, cuffs and buttons that sat on the missing cloth go with it, and the body underneath is drawn so skin shows through. What tears is cloth, denim, knit, felt and (less) leather on tops, bottoms and capes. Armour, boots, gloves, hats and gear keep their shape and only weather, and many of the themed parts add touches of their own: a cracked visor, a missing pauldron, lights gone dark. Which sleeve goes and where the holes are is fixed per part, so a character looks the same every time it is built.

### Colourways

```ts
import { PRESETS, recolor } from 'flexoid';

const squad = [1, 2, 3, 4].map((seed) => new Flexoid(recolor(PRESETS.Outlaw, seed)));
```

`recolor(config, seed)` returns the same outfit in another colourway: every dyed channel moves round the colour wheel by the same amount, so colours that matched still match; greys stay grey, leather stays brown, lights get a colour of their own, and metal, glass, skin and hair are left alone. Every colour can still be set by hand per channel (`colors`), which is how the presets are made.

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

Every animation goes into the file unless you say which ones you want, by group or by name:

```bash
npm run export -- Knight --groups Basics,Move,Fight
```

```bash
npm run export -- Knight --clips Idle,Walk,Run,Jump
```

In your own Node script, import the small polyfill first:

```ts
import 'flexoid/node';
import { Flexoid, exportGLB } from 'flexoid';
const glb = await exportGLB(new Flexoid({ parts: { top: 'hoodie' } }));
```

The file contains the T-pose mesh, the skeleton, the clips as named animations, and the textures. A fully geared character is 4–7 MB of mesh and textures (60k–120k triangles at the default detail, the heavy end being layered winter and armour outfits; `detail: 0.6` roughly halves that); all 117 clips add about 5 MB, a set of twenty or so about 1 MB. The Workshop has the same choice under *Animations in the file*. The mesh is one skinned mesh per material: `body_skin`, `body_head` (the painted face), `body_ear`, `body_earIn` (the shaded bowl of the ear), `body_eye`, then `<slot>_<channel>` for every colour channel of every part worn. Bone names follow Unity's Humanoid convention, so the rig maps automatically in Unity and retargets cleanly elsewhere. Because every outfit shares the same skeleton, you can export several outfits and swap their meshes on one animated rig in your engine.

## For games: one mesh, one texture

A full character is dozens of meshes, each a draw call, and tens of thousands of triangles. Ask for a game build and the same config comes out as one skinned mesh with one texture, at one of four levels of detail:

```ts
const hero = new Flexoid(config, { game: { lod: 0 } });    // the full build, baked: for close-ups
const person = new Flexoid(config, { game: true });        // level 1: 8,000 triangles, a 1024 px atlas
const far = new Flexoid(config, { game: { lod: 2 } });     // 5,000 triangles, 512 px, fewer finger bones
const crowd = new Flexoid(config, { game: { lod: 3 } });   // 2,500 triangles, 256 px
scene.add(person.object);                                   // every level plays the same clips
```

| Level | For | Triangles | Texture | Bones | Differs from the full build in |
|---|---|---|---|---|---|
| 0 | close-ups, portraits, a character screen | no budget: 44,000–80,000 | 2048 px, and two of 256 px | 56 | 0.00% of the picture (0.05%) |
| 1, the default | the distance a game shows people at | 8,000 | 1024 px | 56 | 0.8% (2.6%) |
| 2 | further off, small screens | 5,000 | 512 px | 38 | 1.8% (4.5%) |
| 3 | a crowd | 2,500 | 256 px | 38 | 4.6% (9.9%) |

The last column is how the levels are graded: by what is lost, not by a count. Every preset is drawn from three sides as the full build and as the game build, ink lines on, the figure about 500 px tall, and the pixels whose colour is off by more than a quarter of its range are counted: the median of the 126 views, the worst of them in brackets. Levels 2 and 3 are judged closer up here than they are meant to be seen.

**Level 0 is the full build, baked.** It takes the character at its own `detail`, with every drawn line and the ink channel's seams and folds; leaves out the triangles that lie under another piece; and takes a row out of a surface only where that moves it by less than a fifth of a millimetre and leaves the painted shade as it was. No triangle count is aimed at: 11–35% of the full build's triangles go this way, nearly all of them out of sight. Every inked tile is in the atlas at the size the full build shows it (256 px a repeat) and the painted face at 1024 px. Two small textures beside the atlas say how rough and how metallic each spot is and what glows, so steel shines and lamps are lit as before. What is left of the difference: the face has no normal map.

**Levels 1 to 3 are made for distance.** They build the character at half detail and without drawn lines; leave out every triangle that lies under another piece (skin under clothes, a shirt under a jacket; loose cloth such as skirts and cloaks hides nothing, since it swings away); thin the rest row by row to the budget, giving up triangles where bones bend the least and keeping them longest on the face and on what is worn on it; give each layer room over the coarser one under it (what a cover hides is tucked in, what lies on top is lifted); and pack the inked tiles, the face and the eyes into one atlas, shrunk to fit. They are one matte material: colours and the painted shading are in the vertex colours.

At every level the result is one mesh, `game_opaque`, and a second, `game_glass`, only when something transparent is worn (a visor, a helmet bubble). Each option of a level can be given on its own:

| Option | Level 1 | |
|---|---|---|
| `lod` | 1 | one of the four sets above; whatever else is given overrides it |
| `triangles` | 8000 | the budget for the whole figure; `0` for none (level 0) |
| `tolerance` | none | thin by what is lost instead of to a count: a row goes only while the surface moves less than this, in metres on a 1.75 m figure. Level 0 uses 0.0002; with 0.001 it has another 10–25% fewer triangles |
| `atlas` | 1024 | side of the texture in pixels: 256, 512, 1024 or 2048 |
| `bones` | `'all'` | `'few'` hangs ring and little fingers on the middle finger's bones and fingertips on the joint before: 38 bones to export instead of 56 |
| `detail` | 0.5 | the detail the character is built at before thinning; level 0 takes the character's own |
| `lines` | `false` | `true` keeps drawn lines (seams, a plaid, stitches) as geometry, `'ink'` the ink channel as well (level 0) |
| `sharp` | `false` | the atlas of level 0: tiles at full size, with the roughness, metalness and glow textures |

Everything else is as before: the same config builds the same character every time, the bones keep their names, `setPart`, `setColor`, `setBody` and the four wear levels all work (a change bakes the whole character again: about 0.5 s, 0.7–1 s at level 0; with a worker, below, off the page's thread), and `InkRenderer` draws its lines between the pieces of the one mesh as it does between the meshes of the full build. The levels are skinned to the same bones, so an engine can hang them on one skeleton and switch by distance; Flexoid builds one level per character and does not switch them itself.

Level 0 against the full build at its default detail, files without clips:

| | full: meshes | triangles | .glb | level 0: meshes | triangles | .glb | quantized |
|---|---|---|---|---|---|---|---|
| Astronaut | 42 | 57,672 | 3,934 KB | 2 | 48,954 | 2,494 KB | 2,228 KB |
| Salvager | 54 | 77,211 | 5,065 KB | 2 | 65,134 | 3,498 KB | 3,135 KB |
| Farmhand | 40 | 99,074 | 6,333 KB | 1 | 79,167 | 4,558 KB | 4,129 KB |
| Woodsman | 48 | 86,914 | 5,719 KB | 1 | 57,830 | 3,567 KB | 3,252 KB |

Level 1 against the full build at detail 0.6:

| | full: meshes | triangles | .glb | level 1: meshes | triangles | .glb | quantized |
|---|---|---|---|---|---|---|---|
| Astronaut | 42 | 32,705 | 2,964 KB | 2 | 7,994 | 559 KB | 501 KB |
| Salvager | 54 | 45,897 | 3,863 KB | 2 | 7,994 | 612 KB | 550 KB |
| Farmhand | 40 | 54,096 | 4,648 KB | 1 | 7,998 | 619 KB | 559 KB |
| Woodsman | 48 | 46,392 | 4,189 KB | 1 | 7,981 | 548 KB | 496 KB |

Quantized, the same four are 283–350 KB at level 2 and 144–196 KB at level 3. Twenty clips add about 0.8 MB to a file (0.5 MB with `bones: 'few'`), unless they are shared (below). `npx tsx scripts/dev/game-report.ts --lod 0` prints these tables for any presets and level.

What levels 1 to 3 give up: drawn lines and anything finer than their triangles; metal's shine, a lamp's glow and the face's normal map; and at low budgets the holes of torn cloth can close and a contact shadow becomes a flat tone. What level 0 costs: as many triangles as a full build nearly, and a 2048 px texture for each character (22 MB on a graphics card with its mipmaps, uncompressed).

### Changing a game build without a stall

A bake is plain computation, so a worker can do it. Give the character one and nothing blocks the page:

```ts
const worker = new Worker(new URL('flexoid/worker', import.meta.url), { type: 'module' });
const hero = new Flexoid(config, { game: { lod: 0 }, worker });
scene.add(hero.object);          // the skeleton and the clips are there at once; the mesh is on its way
hero.play('Idle');
await hero.ready;                // what is shown is what is configured

hero.setPart('hat', 'wizard');   // returns at once; the build shown stays, skeleton and all, until the new one is in
hero.setBody({ height: 1.9 }).setPart('boots', 'tall');   // changes made together are one build
await hero.ready;
```

The page posts the configuration; the worker answers with the finished arrays, handed over without a copy; skeleton, mesh and the clip playing then change in one step, so the character is whole at every frame. In Chromium a hat swap at level 0 holds the page for 7 ms instead of 715 (6–8 ms instead of 590 at level 1), and the new build is in after 0.5–0.8 s. What is left on the page's thread is the browser's own upload of the new texture when it is first drawn.

- One worker serves any number of characters, one build at a time. While a character's build is being made, its further changes wait and go out as one.
- `ready` resolves when the character shown is the one configured, and rejects if its build failed. `stats()` and `exportGLB` see what is shown: await `ready` first.
- A worker knows the parts its own script registered. With parts of your own, make the worker's script yours: import them, then `serveBuilds(self)` (from `flexoid`), which is all `flexoid/worker` does.
- `localWorker()` is the same on the page's own thread, for Node, for tests and for pages that may not start workers: the build blocks, everything else behaves alike.
- `Flexoid.gameData(config, game)` is the bake as plain arrays with no scene made, and `gameMeshes(data)` the meshes of it, for a pipeline of your own.

The full build takes no worker; it changes in place, piece by piece.

### Smaller files

`exportGLB(character, options)` writes any build, full or game, and can make the file smaller:

| Option | |
|---|---|
| `quantize: true` | positions, normals and skin weights as 16-bit integers, joints as bytes: about two thirds of the geometry, nothing to see. The file then requires `KHR_mesh_quantization` (three.js, Babylon, Godot, Unity glTFast and Blender read it). |
| `merge: true` | full build only: one mesh per material instead of one per colour channel, the colours moved into the vertices; 40–55 meshes become 12–14. Channels can no longer be recoloured one by one in what loads the file. |
| `faceResolution: 256` | full build only: the painted face scaled down (it is 1024 px, and with its normal map between 1 and 1.6 MB of a file) |
| `faceNormalMap: false` | full build only: no normal map on the face |
| `bones: 'used'` | leaves out finger bones nothing hangs on (the default for a game build with `bones: 'few'`) |
| `inkIds: false` | a game build or a merged one without the surface number `InkRenderer` reads (`_INKID`, four bytes a vertex): 5–8% of the file, for a renderer that draws no lines between pieces |

A full Salvager goes from 3.9 MB to 2.1 MB with the first four. From the command line:

```bash
npm run export -- Knight --game
```

```bash
npm run export -- Knight --lod 0 --quantize
```

```bash
npm run export -- Knight --lod 2 --quantize --clips Idle,Walk,Run
```

```bash
npm run export -- Knight --merge --quantize --face 256 --no-face-normal
```

Served gzipped, these files are about half their size again.

### One set of clips for everybody

Clips are baked per skeleton, and the skeleton follows the body sliders. To keep the clips out of every person's file, export them once and fit them to each body when it loads:

```ts
import { exportClips, exportGLB, fitClip, Flexoid } from 'flexoid';

// once, when the assets are made
const ref = new Flexoid({}, { game: { bones: 'few' } });
const clipsFile = await exportClips(ref, { animations: ['Idle', 'Walk', 'Run', 'Sit'] });   // skeleton and clips, no mesh
const personFile = await exportGLB(new Flexoid(config, { game: { bones: 'few' } }), { animations: 'none', quantize: true });

// in the game, with three's GLTFLoader
const clips = await loader.loadAsync('clips.glb');
const person = await loader.loadAsync('person.glb');
const from = clips.scene.getObjectByName('Root').userData.flexoid;      // the stance each file carries
const to = person.scene.getObjectByName('Root').userData.flexoid;
const mixer = new THREE.AnimationMixer(person.scene);
mixer.clipAction(fitClip(clips.animations[1], from, to)).play();
```

```bash
npm run export -- Knight clips.glb --clips-only --few-bones --groups Basics,Move
```

Bodies whose `stance.skeleton` is the same share clips as they are; `fitClip` hands the clip back untouched. For any other body it moves the hips track to the new leg length and solves both legs again from where the feet were put down, so feet land on the floor as they do in a clip baked for that body (within 3 mm on every body tried, where the clip as it is leaves them centimetres off, twenty and more on a much shorter or taller body). Height and head size alone change nothing else: those bodies are exact. What is left is in the arms: a hand sent to a spot on the body (on the hips, to the mouth) misses by 1 to 5 cm when shoulders or arm length differ from the body the clips were baked on, more at the ends of the sliders. Characters that need that exact keep their own clips.

Export every person the same way (all with `bones: 'few'`, or none) so the files have the same bones as the clips.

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

Cloth drawn with `c.loft` over the body, with a `lipStart` / `lipEnd` on its free edges, wears out by itself in the `top`, `bottom` and `cape` slots (pass `tear: true` to opt in elsewhere, `tear: false` or `c.whole()` to stay in one piece, `c.keepHem('torso')` when the hem is a seam something else hangs from). For touches of your own there are `c.condition` (0–3), `c.ragged`, `c.torn` and `c.rand(n)`, a number that is fixed per part: skip the cuffs when ragged, crack the lens when torn.

Besides `loft` there are `sweep` (straps, cords, horns), `sheet`, `lathe`, `ball`, `box` and `cyl` for free-standing shapes, each taking a bone (or a weight function) to follow. `kind` picks the material look: `cloth`, `denim`, `knit`, `felt`, `straw`, `leather`, `rubber`, `metal`, `mail`, `skin`, `hair`, `fur`, `glass`, `plastic`, `eye`, `glow`. Give a part `themes: ['scifi']` to file it under a world (or register a whole file's worth with `const registerPart = themed('scifi')`), and `tags` so other parts can make room for it: `sleeves` / `thicksleeves` / `halfsleeves` on tops, `tall` on boots, `cuffed` on gloves, `bulky` / `trousers` / `short` on bottoms, `armor`, `skirted`, `open`. Have a look at `src/parts/` for the built-in catalogue; `historic.ts`, `modern.ts` and `scifi.ts` hold the themed sets.

## Project layout

```
src/core      tubes, mesh builder, skeleton, body parameters, rig
src/body      body, sculpted head, face and eye textures
src/parts     the part catalogue (one file per slot family, plus historic.ts, modern.ts, scifi.ts), wear and tear (tear.ts)
src/anim      pose controls, leg and arm IK, the clips (clips.ts, story.ts, moves.ts, social.ts, combat.ts), cape solver, fitting a clip to another body (fit.ts)
src/game      the game build: what is hidden (hidden.ts), thinning to a budget (simplify.ts), atlas and welding (bake.ts), builds for another thread (serve.ts)
src/          Flexoid class, materials, inked textures, ink renderer, export, presets, random, the build worker's script (worker.ts)
demo/         the Flexoid Workshop customizer
scripts/      command-line export, contact sheets (shot.cjs), dev helpers (scripts/dev)
tests/        catalogue, animation, live changes, game build, worker and export checks
docs/         notes for working on the code
```

To change or extend Flexoid, start with the notes in `docs/`: [architecture](docs/ARCHITECTURE.md), [writing parts](docs/PARTS.md), [wear and tear](docs/WEAR.md), [animation](docs/ANIMATION.md), [development workflow](docs/DEVELOPMENT.md) and [status and known weak spots](docs/STATUS.md).

```bash
npm test
```

```bash
npm run typecheck
```

## Limits worth knowing

- Everything is generated by code: the style is a stylised comic look, not hand-painted concept art, and the hatching is procedural: patches of pen strokes spread over a material, not placed where the shadows fall.
- The painted shading is baked for the rest pose: a contact shadow under a raised arm stays where it was painted. It is subtle enough not to read as wrong, and it is what gives the flat-lit look its depth.
- Painting a face takes a moment (about two seconds at the default 1024 px). An editor can build with `new Flexoid(config, { faceResolution: 384 })` and call `await f.refineFace(1024)` once the sliders stop, as the Workshop does; the fine texture is painted in slices between frames.
- Wear is built in, not a slider: changing a piece's condition draws it again. Torn cloth is cut along the mesh, so a rip is as fine as the mesh is (raise `detail` for close-ups), holes sit in fixed places per garment, and skirts and cloaks fray at the hem but get no holes.
- Ink outlines are drawn by `InkRenderer` at render time and do not travel inside the GLB.
- Levels 1 to 3 of the game build are for the distance games show people at: no drawn lines, one matte material, and coarser shapes the lower the level. A close-up wants level 0 or the full build, and level 0 is nearly as heavy as the full build in everything but draw calls.
- There are no facial bones or blend shapes: expressions are chosen at build time (`face`), not animated.
- Capes are driven by baked bone motion, not live cloth simulation; in an engine you can replace the four `Cape` bones' animation with physics.
