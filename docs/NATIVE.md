# Flexoid in C++, drawn with Vulkan

A native library that generates and draws, so that a game needs no JavaScript: what `src/` does, in C++, with a renderer in place of three.js. **What is there** (2026-12-25): the generators and what moves a figure ("How the C++ is made"), an interface for a game ("What a game is given"), and a renderer for people ("The renderer"). **What is not**: animals and props have no interface and are not drawn, nor is the full build; nothing has run on a telephone. Flexitect and Flexenv are to have the same, and what the three share (the qualities, the description of a frame, the maths) is the same file in each. None of them needs another.

## What it has to be

- **C++20 with CMake, in `native/`.** Two targets: the core, which generates and needs nothing, and the renderer, which needs Vulkan 1.1 and no extension. No window and no engine: the game hands over its device and its command buffers.
- **The TypeScript stays the reference.** The same configuration gives the same arrays, bit for bit (`GameData`, clips, animals, props). Pictures are compared with a tolerance: two graphics cards do not agree on the last bit either.
- **No threads of its own.** A bake is a function without side effects that the game runs on whichever thread it likes, as the worker is given one now.
- **Nothing is left out for good.** The first version draws game builds (levels 0 to 3). Animals and props, what acts in a place (`src/world`), and the full build, 30 to 55 meshes with the skin, eye and hair shaders of `src/flesh.ts`, come after it.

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
| `chance` | 96 people drawn by chance at any level, in the four styles and between them, and 64 animals of any breed, shape, coat and clothes: what no preset asks for. What is refused has to be refused by both | 364 | 116 on eight |

The files are in `tests/fingerprints/`, and the head of each says which source (`git rev-parse HEAD:src`), which V8 and which system made it. They are not part of the test suite: a change to a generator changes them, as it should. Make them again when a comparison is due. The lines are the same however the work is split, so nothing in them depends on what was made before.

**Two systems do not agree with each other today.** V8 has its own `sin`, `exp`, `hypot` and the rest, but `Math.pow` and `**` are the operating system's: Windows and Linux differ in the last bit of about one result in 1,600, and the C++, which brings a `pow` of its own (fdlibm's, as V8's other functions are), differs from Node on Windows in 7 of 100, never for a square or a root. So `npm run native` gives Node that same `pow` for the comparison (`scripts/dev/pow.mjs`), and what is compared is everything else. Were it used in the TypeScript as well, all systems and the C++ would agree, and last bits of what is made today would change: in 21 of the 1,000 clips, 9 of the 83 animals, 5 of the 171 lines of people, one of the 932 parts, and the usual body the parts are tried on. That is not decided.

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

What is hashed is the array the bake made, not what is packed for the card.

**Bones** are 3 × 4 matrices in one storage buffer for everybody, 4.3 kB a person, written once a frame, and already in the world's space. The vertex shader reads them by the instance's number, so people of one build are one draw. Indirect draws are not needed for a hundred people and are left out.

**The face** has 31 shapes, of which 11 at most are on at once and six usually (all 165 expressions). So a face is given a list of up to 12, number and weight, and the shader adds up those alone. The offsets are 4 × 16 bits in a storage buffer.

## The renderer

`native/vulkan`: `flexoid_view.h` is what a game includes, and its head shows how. `flex/` is shared with Flexitect and Flexenv, letter for letter Flexitect's: the frame, the shadow maps, the finish, memory and what is sent to the card. The shaders are in `glsl/`; after a change `node native/vulkan/shaders.mjs` makes `flexoid_shaders.h` of them (it wants `glslc`, a game does not).

```cpp
flexoid::View people(gpu, stage, target);
const auto knight = people.add(std::move(*person));               // what flexoid::make gave
const auto there = people.stand(knight, flex::stood({2, 0, -5}, 0.6f));
// each frame, between stage.begin and the game's own drawing:
people.pose(there, *figure->pose());
people.prepare(cmd);                                              // then shade(cmd, k) for each map, draw(cmd), glass(cmd)
```

In a frame:

1. **Posing** is the game's, on its threads: `figure->update(dt)` and `pose()`. `View::seen` says how many pixels high somebody was in the last frame, so who is far or out of sight need not be posed every frame.
2. **Who and how fine** (`prepare`). A ball about the hips, as wide as the figure can reach in any pose (`reachOf`), against the camera and each shadow map. The level goes by pixels to a metre at the figure, times the quality's `closer`: level 0 from 400, 1 from 160, 2 from 60, 3 below that; who is lower than the quality's `least` in pixels is not drawn, and what is held or worn goes with whoever has it. At a height of 1080 pixels and a view of 50° these are about 3, 7, 19 and 390 m. A figure has to pass a limit by a tenth before it gets coarser, or it would flicker.
3. **Sending.** The coarsest level of everybody first, then what is seen, largest first, so many bytes a frame (`ViewOptions.sent`). Until a level is there the next coarser one is drawn. The smaller sizes of an atlas are made by the card. Past `ViewOptions.held` fine levels that nobody was seen at for two seconds are let go.
4. **Shadows.** Into each map that is due, from stream 0, with no fragment shader: the coarsest level, but in the nearest map level 1 or what is drawn, or a figure lies in the shade of itself.
5. **Solid things**, near ones first, into the picture and, where lines are wanted, into a second attachment of four bytes: the normal in two, the surface's number, and how much of the pixel is covered. three.js draws every figure twice for its lines; here it is once. People of one build at one level are one draw a mesh.
6. **Glass**, blended, from far to near.
7. **The finish**, one for the whole frame and for all three libraries: lines, shade in corners, glow, tone mapping.

**The lines** are where two numbers meet, at a step in depth, along creases and round the figure. The surface's byte says which of them it wants, by the row its number is in; the rows are the same in all three libraries:

| Number | Lines | Here |
|---|---|---|
| 0 | none of its own; what stands before it has its outline | where nothing is |
| 1 | none, and none against it | what a game keeps out of the ink |
| 2 to 31 | an outline only | nothing |
| 32 to 63 | the same, and the boldest folds | nothing |
| 64 to 127 | everything but hollows | a painted surface, the face, the neck |
| 128 to 255 | everything | clothes, things |

**The surfaces of one figure are numbered one after another** from a start of its own: a jacket lies millimetres over a shirt, and neither the normal nor the distance tells them apart. One person has up to 45 surfaces at level 1, so with three people two surfaces of two of them can have the same number; they are then told apart by normal and distance, as in three.js.

**Materials** are few, and all known beforehand, so every pipeline is made while the game loads (`figure.frag`, by constants):

| | |
|---|---|
| levels 1 to 3 | matte, colour × atlas; light from the sun, the lamps and all round; from `high` on a little gloss |
| level 0 | the same with what shines and what glows (`made`, `glow`) |
| a real surface | relief and roughness from two pictures the size of the atlas |
| painted, flat | the ramps of `src/cel.ts`, told by `Person.surface` |
| glass | blended |

The hologram (`src/hologram.ts`) and `PaintHold` (`src/paint.ts`) are not there.

**Looking at it:**

```bash
native/build/bin/view out.png --who Knight,anyone/7 --clip Walk --face grin --line 1.1 --quality high --check
```

It needs no window. `--check` turns the validation layer on, `--crowd 60` stands so many of them there and has them walk, `--level 2` draws that level however large it is, `--style cartoon`, `--hour 0 --lamp`; the head of `test/view.cpp` has the rest.

**On a phone** (Android 13, Adreno 740, 1920 × 1080, 2026-12-25), milliseconds a frame:

| | `phone` | `low` | `medium` | `high` | `ultra` |
|---|---|---|---|---|---|
| one figure, the graphics processor | 0.9 | 1.1 | 4.5 | 4.5 | 4.5 |
| a crowd of 60, the graphics processor | 1.8 | 3.2 | 7.2 | 9.3 | 9.9 |
| of them drawn | 10 | 16 | 30 | 60 | 60 |
| triangles of them, in thousands | 50 | 81 | 151 | 433 | 481 |
| all 60 posed, one thread (whose clock follows the load) | 3.4 | 3.5 | 6.2 | 6.0 | 6.5 |
| memory of the card used, in MB | 30 | 34 | 87 | 113 | 153 |

From `medium` on most of it is the shared frame (four samples, the finish), which one figure pays as well. Pipelines take 0.4 s once. The same scenes drawn there and on a PC (RTX 4080 Laptop) are 0.3 to 0.5 of 255 apart on average, and there the validation layer has nothing to say; the phone has no such layer, so `--check` stops there.

**Held against three.js** (`Knight`, `anyone(7)`, `anyone(12)` at level 1, walking, with a grin): the same shapes, paint, faces and glass. Two things are not the same. `src/ink.ts` draws the outline of a whole figure twice as wide as the lines within it; here a game asks for that (`Look::outline`, 1 unless given). And the light is the shared frame's, not the page's studio.

## The qualities

The five words (`phone`, `low`, `medium`, `high`, `ultra`) and most rows are shared. How it goes with Flexoid: an atlas is at most four times `texture` and at most 2048, which caps the level: 2 on `phone`, 1 on `low` and `medium`, 0 from `high`. `samples` (4 at every level), `cascades` (2), `taps` (5, and 9 at `ultra`), `least`, `aniso`, `closer`, `shadow` and `lamps` mean here what they mean elsewhere. Whether there are lines is the style's to say, never the quality's.

One row of its own: people drawn at once at the most, 10, 16, 30, 60 and 120 from `phone` to `ultra` (`ViewOptions.people` says otherwise).

## How the C++ is made

```bash
npm ci --prefix native
```

```bash
npm run native
```

The first is needed once. The second makes `native/gen` from the TypeScript, builds it with CMake (a compiler with C++20 is needed), has Node make every line of the table above from the same sources and holds the C++ to them, all on several processes; `npm run native -- props people` asks for those areas alone, `-- --made` asks what was built last. `NATIVE_BUILD`, `CMAKE_GENERATOR` and `CXX` choose another folder and another compiler.

| | |
|---|---|
| `native/translate`, `native/js` | the translator, and the C++ of what JavaScript itself does. **Flexitect's files, letter for letter**: what is missing is asked for there, never changed here. The cases every construct is tried on are there too |
| `native/three` | the part of three.js the generators use, as TypeScript of a few classes: vectors, matrices, turns, colours, geometries as plain containers, a tree of bones, shapes drawn out, clips and the mixer. three.js's own bodies (its notice is in `LICENSE`). `npx tsx scripts/dev/three-check.ts` holds it against the real one, every method on numbers drawn by chance, to the last bit |
| `native/stand` | what stands in for a file of `src/` that belongs to a browser: `host.ts` (a clock, dice, something done later), the studio's light, the ink's pass, the materials of shadows, the sphere a figure is in. Which for which is `OWN` in `scripts/native.ts` |
| `native/flexoid.ts`, `native/tight.ts` | what a game is given, and how a mesh is packed for the card; `native/test/door.*` holds it to Node |
| `native/vulkan` | the renderer |
| `native/prints.ts`, `native/prints/` | what the fingerprints are asked through |
| `native/gen`, `native/build` | made, not kept |

**What `src/` may not do**, or the C++ lacks it. `tests/native.test.ts` reads the sources for it:

- no clock, no dice and nothing done later but through `src/host.ts`;
- no generators (`function*`): a list; no `Proxy`, `DataView`, `TextEncoder`, `normalize`;
- a list is a list: no field put on one (`Object.assign(rows, { rounds })`), and none with gaps that `forEach` or `map` is to skip: in C++ a gap is there, as `undefined`;
- a part asks what else is worn by `c.wears(slot)` or `c.has(slot, tag)`, never by `c.worn`, which is a proxy.

What the translator cannot say in C++ it lists with file and line, and the program stops where it is reached.

**What came of it** (2026-12-25): all 3,505 lines of the table above are the same as Node's, and the 682 of what a game is given, with MSVC 14.44, with GCC 13.2 and with the Clang of the Android NDK 29 on an arm64 phone. The library starts in 0.1 s, once a thread, and a stack of 1 MB is enough for it. Everything made anew takes about ten minutes with MSVC on a PC with 24 threads and six with GCC, 80 s of that for the translator; the NDK takes a minute and a half for the C++ alone.

For a phone: `cmake -S native -B out -G Ninja -DCMAKE_TOOLCHAIN_FILE=<ndk>/build/cmake/android.toolchain.cmake -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-29 -DANDROID_STL=c++_static -DCMAKE_BUILD_TYPE=Release`, after `npm run native` has made `native/gen`. The programs in `out/bin` run from a shell on the phone; they are 54 MB each once `llvm-strip` has been over them, nearly all of it the library.

One person on one thread of a PC, in seconds (the mean of three presets, in turns, on the fast cores):

| Level | C++, MSVC | C++, GCC | Node |
|---|---|---|---|
| 0 | 3.1 | 3.4 | 2.7 |
| 1 | 1.75 | 1.8 | 1.55 |
| 2 | 1.5 | 1.6 | 1.4 |
| 3 | 1.3 | 1.4 | 1.2 |

**So the C++ is no faster than Node yet, but 8 to 16 % slower with MSVC and 15 to 25 % with GCC.** What it has over Node is that a game needs no Node, and makes as many people at once as there are threads. (Windows puts a program without a window on the slow cores, where all of it takes half as long again: measure with the program held to the fast ones.)

About a quarter of the time is `Field.cast` in `src/game/hidden.ts`, which looks for what lies under something else.

And figures of somebody who is made (`Knight`, one thread, milliseconds; the phone's before the hips of a body were kept, `seatRelief`, which took a figure on the PC from 22 to 2.3):

| | C++, MSVC | C++, GCC | Node | C++ on a phone |
|---|---|---|---|---|
| one more `Figure` | 2.3 | 3.2 | 1.8 | 14 |
| a clip that was not baked with it | 15 | 32 | 17 | 8 |
| a hundred that walk, one frame | 7.7 | 10 | 6.9 | 5.9 |
| `make` at level 0, 1, 2, 3 | 1,440, 900, 1,060, 1,290 | 1,560, 960, 1,250, 1,430 | 1,820, 860, 1,130, 1,060 | 1,340, 850, 810, 750 |

**A game's own parts.** `registerPart` is open to a game's TypeScript. A native game has its parts translated along with the library.

## What a game is given

`native/flexoid.ts` is all a C++ game sees of the generators. It is TypeScript like the rest, and the translator makes `flexoid.h` of what it exports: plain structs, functions and classes in the namespace `flexoid`, with what is said of each.

```cpp
#include "flexoid.h"

const auto knight = flexoid::make(*flexoid::preset("Knight"));   // or flexoid::anyone(7), or a configuration as JSON
if (!knight) puts(knight.why.c_str());                           // nothing is thrown: an answer says why there is none
auto figure = flexoid::Figure::make(knight->kept);
figure->play("Walk");
for (;;) {
  for (const flexoid::Mark& m : *figure->update(1 / 60.0)) if (m.kind == "step") …;
  const auto pose = figure->pose();                              // bones, face, things, eye, hips
}
```

- `make` takes seconds: a thread of its own, as many at once as there are. Each thread has a library to itself, which `flexoid::leave()` lets go. What comes back is plain data, of no thread.
- `Person.levels` has the meshes packed for the card (`native/tight.ts` says how: 32 bytes a vertex, as above) and the pictures as plain pixels.
- A `Figure` is made from `Person.kept`, a few kilobytes without meshes, on whichever thread it is to live. It plays, gestures, looks, speaks and takes its things in hand. Its `seed` is what its blinks and glances come of, so that a scene goes the same way every time.

`native/test/door.ts` and `door.cpp` put four people and their figures through the same things on both sides (`npm run native -- door`).

## Not decided

- Something for the feet to stand on at `phone`, which has no shadows.
- Whether the C++ that is made is committed or made for releases. It is 45 MB from 16 MB of TypeScript.
- Compressed atlases. A quarter of the memory, but the game would have to compress them itself as it makes them.
- Skinning once a frame in a compute shader in place of in each pass. It saves work where there are several cascades, and costs memory and a pass before all others. To be measured against the plain way.
- Where memory comes from: blocks of its own, or asked of the game.

## Not measured

Any time on a graphics card, any telephone, what the library adds to a game's size (`prints.exe`, which has all of it, is 71 MB).
