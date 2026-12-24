# Flexoid in C++, drawn with Vulkan: the design

**A draft of 2026-12-24. Nothing of it is built.** The aim is a native library that generates and draws, so that a game needs no JavaScript: what `src/` does, in C++, with a renderer in place of three.js. Flexitect and Flexenv are to have the same, and what the three share (the qualities, the description of a frame, the maths) is the same file in each. None of them needs another.

What is marked *draft* is a number nobody has measured on a graphics card yet.

## What it has to be

- **C++20 with CMake, in `native/`.** Two targets: the core, which generates and needs nothing, and the renderer, which needs Vulkan 1.1 and no extension. No window and no engine: the game hands over its device and its command buffers.
- **The TypeScript stays the reference.** The same configuration gives the same arrays, bit for bit (`GameData`, clips, animals, props). Pictures are compared with a tolerance: two graphics cards do not agree on the last bit either.
- **No threads of its own.** A bake is a function without side effects that the game runs on whichever thread it likes, as the worker is given one now.
- **Nothing is left out for good.** The first version draws game builds (levels 0 to 3). The full build, 30 to 55 meshes with the skin, eye and hair shaders of `src/flesh.ts`, comes after it.

In this order, because each step can be used before the next is there:

1. a reader of `packGame`'s blocks (twelve bytes, JSON, plain arrays: no engine is in them), the skeleton, clips and their crossing over;
2. the renderer, for people from such blocks;
3. the generators, translated or ported;
4. what acts in a place (`src/world`), the animals' own clips, the full build.

## What the C++ is held against

`scripts/dev/fingerprints.ts` writes a line for each thing the generators make, with a hash for each of its arrays, so that a difference says which array of what:

```bash
npx tsx scripts/dev/fingerprints.ts people --jobs 6
```

```bash
npx tsx scripts/dev/fingerprints.ts people --check --jobs 6
```

| Area | What | Lines | Seconds |
|---|---|---|---|
| `maths` | JavaScript's own functions over 200,000 numbers each: where these differ, nothing else can agree | 18 | 0.3 |
| `configs` | the ids in the order they are registered, and what `randomConfig` makes of 200 seeds, every theme and every world | 318 | 0.2 |
| `tiles` | the inked tiles, every kind at every wear | 67 | 1.4 |
| `people` | twelve presets at four levels, array by array, with their faces and the things they keep | 171 | 35 on six processes |
| `parts` | every part by itself on the usual body, and the body as the part leaves it | 932 | 90 on six |
| `clips` | every clip on the usual body and on a child | 1,000 | 11 on four |
| `props` | every prop, piece by piece | 552 | 0.7 |
| `animals` | the first breed of every kind: flesh, coat, meshes | 83 | 10 on six |

The files are in `tests/fingerprints/`, and the head of each says which source (`git rev-parse HEAD:src`), which V8 and which system made it. They are not part of the test suite: a change to a generator changes them, as it should. Make them again when a comparison is due. The lines are the same however the work is split, so nothing in them depends on what was made before.

**Two systems do not agree with each other today.** V8 has its own `sin`, `exp`, `hypot` and the rest, but `Math.pow` and `**` are the operating system's: Windows and Linux differ in the last bit of about one result in 1,600. A `pow` of our own would end that, in the TypeScript and in the C++; it changes last bits of what is made now, so it is measured first.

## What there is to draw

Measured on twelve of the presets with a moving face; the triangles are budgets but for level 0. Level 0 is of 89 presets.

| Level | Vertices | Triangles | Furthest a surface is moved | Atlas | On the card, with mipmaps |
|---|---|---|---|---|---|
| 0 | 56,500 | 86,700 | 0.2 mm | 2048 | 22 MB |
| 1 | 6,600 | 8,000 | 12 mm | 1024 | 5.6 MB |
| 2 | 4,600 | 5,000 | 23 mm | 512 | 1.4 MB |
| 3 | 2,700 | 2,500 | 42 mm | 256 | 0.35 MB |

A person is one to three meshes: the body, the face where it moves, and glass where some is worn; and one more for each thing taken out. Nothing in a game build is cut out by a texture. Between 7 and 9 vertices in 100 hang on more than two bones.

**Vertices: 32 bytes in two streams**, where the arrays have 47. All of these are formats every Vulkan device has to read.

| Stream | Bytes | |
|---|---|---|
| 0, for shadows as well | 16 | position as 3 × 16 bits in the box of the mesh (0.06 mm for a box of 4 m) and 16 spare; four bones and four weights as bytes |
| 1 | 16 | normal as two 16-bit numbers (octahedral); uv 2 × 16; colour 3 × 16 and the surface's number |

The box is multiplied into the bones' matrices, so the shader does nothing for it. What is hashed is the array the bake made, not what is packed for the card.

**Bones** are 3 × 4 matrices in one storage buffer for everybody, 4.3 kB a person, written once a frame. The vertex shader reads them by the instance's number, so people of one build are one draw. Indirect draws are not needed for a hundred people and are left out.

**The face** has 31 shapes, of which 11 at most are on at once and six usually (all 165 expressions). So a face is given a list of up to 12, number and weight, and the shader adds up those alone. The offsets are 4 × 16 bits in a storage buffer. At level 3 the shapes are left off.

## A frame

1. **Posing**, on the game's threads: clips, gestures, feet, looks. Who is far is posed every second or third frame, as `Performer.every` has it.
2. **Who and how fine.** A sphere about the hips, as wide as the figure can reach in any pose (`reachOf`), against the camera and each shadow map. The level goes by pixels to a metre at the figure, times the quality's `closer`: level 0 from 400, 1 from 160, 2 from 60, 3 below that, nobody under 3 (*draft*). At a height of 1080 pixels and a view of 50° these are about 3, 7, 19 and 390 m. A figure at a limit has to pass it by a tenth before it changes, or it would flicker.
3. **Shadows.** Into each cascade of the game's one shadow map, with the coarsest level a person has, from stream 0, with no fragment shader.
4. **Solid things**, near ones first, into the picture and, where lines are wanted, into a second attachment of whole numbers, two of 32 bits: the depth, and the surface's number (16 bits) with the normal (2 × 8 bits). three.js draws every figure twice for its lines; here it is once.
5. **Glass**, blended.
6. **The finish**, one for the whole frame and for all three libraries: lines, shade in corners, glow, tone mapping.

**The lines** are those of `src/ink.ts`: where two numbers meet, at a step in depth, along creases, round the figure, in hollows. Today a pixel takes up to 42 looks at textures, because depth and number are apart; with both in one place it takes 25. Two things have to be seen to:

- **The numbers run out now.** One person has up to 45 surfaces at level 1, and there are 126 numbers, so with three people two surfaces that touch can have the same. A third of 16 bits, the other two being for houses and land, holds 480 people of 45 surfaces.
- **Several samples a pixel.** Averaging two surfaces' numbers would make a third. Vulkan takes one sample of a whole number instead, which is right. But a device need not offer several samples for such a format. Where it does not, the lines get a pass of their own with one sample, as now.

Glass is blended in the picture and must not be in the numbers. That takes `independentBlend`, which most devices have and none must. Without it glass is drawn after the numbers are done and loses its rim.

**Materials** are few, and all known beforehand, so every pipeline is made while the game loads:

| | |
|---|---|
| levels 1 to 3 | matte, colour × atlas; light from the sun, the lamps and all round |
| level 0 | the same with what shines and what glows (`made`, `glow`), and a blurred reflection |
| a real surface | relief and roughness from two pictures the size of the atlas |
| painted, flat | the ramps of `src/cel.ts` |
| glass, hologram | blended; `src/hologram.ts` |
| paint under a game's light | `src/paint.ts`: a switch on the ones above |

## What it needs of the frame

View, projection, eye, near and far, the size of the picture and how many pixels a point has (a line's width is in points); sun; light from all round with a direction to it; a blurred reflection for level 0, where there is one; the shadow cascades with their matrices, ends, texel sizes and biases; lamps with units; fog; exposure and which tone mapping, because `PaintHold` undoes a filmic one; time; the wind, for capes, when they are posed; and which of the frames in flight this is.

## The qualities

The five words (`phone`, `low`, `medium`, `high`, `ultra`) and most rows are shared. How it goes with Flexoid: an atlas is at most four times `texture` and at most 2048, which caps the level: 2 on `phone`, 1 on `low` and `medium`, 0 from `high`. `samples`, `aniso`, `closer`, `shadow`, `cascades` and `lamps` mean here what they mean elsewhere. Whether there are lines is the style's to say, never the quality's.

Rows of its own, all *draft*:

| | `phone` | `low` | `medium` | `high` | `ultra` |
|---|---|---|---|---|---|
| people drawn | 10 | 16 | 30 | 60 | 120 |
| neighbours looked at for a line | 4 | 8 | 8 | 8 | 8 |
| lines in hollows | no | no | yes | yes | yes |
| card, ms, with shadows and lines | 1 | 1.5 | 2.5 | 3.5 | 5 |

## What is hard to translate

Counted in `src/` with the compiler's types:

- **three.js in the generators** is nearly all `Vector3`, `Matrix4` and `Quaternion`. Besides: `Color`, `Euler`, `Vector2`, `Matrix3`; `CatmullRomCurve3` in six places; `ExtrudeGeometry` with `Shape` and `Path` in three; one each of a box, a cylinder and a plane; `computeVertexNormals` in two. Geometries, materials and the tree of bones are used as plain containers. Nothing needs a canvas, a renderer or a page: only writing a GLB does.
- **The order things are worked out in.** 11,655 calls have two or more arguments that themselves call or assign something, and 6,655 operators have a call on both sides. JavaScript goes from left to right; C++ leaves the order of arguments open.
- **Things that are shared.** 8,127 vectors are made and 6,524 copied, changed in place and handed on by reference. A C++ value in place of each would be wrong wherever two names hold one vector.
- 27,068 closures; 4,229 objects laid over others, where a field that is not there is not one that is `undefined`; 798 fields looked up by a word; 137 caches by identity; 96 regular expressions.
- **Registering by import.** 893 parts, 84 species, 16 things animals wear and 8 plans, and chance picks by their order. In C++ that has to be one list written out.
- **A game's own parts.** `registerPart` is open to a game's TypeScript. A native game writes them in C++ or has them translated.

## Not decided

- Whether the C++ is translated from the TypeScript or ported by hand; whether what is translated is committed or made for releases. `src/` is 15.7 MB.
- Compressed atlases. A quarter of the memory, but the game would have to compress them itself as it makes them.
- Skinning once a frame in a compute shader in place of in each pass. It saves work where there are several cascades, and costs memory and a pass before all others. To be measured against the plain way.
- Where memory comes from: blocks of its own, or asked of the game.

## Not measured

Any time on a graphics card, any telephone, the size of the library, how long C++ takes to bake a person (Node took 1.8 to 2.4 s for one at levels 1 to 3 here, with three processes at work at once).
