# Flexoid in C++, drawn with Vulkan

A native library that generates and draws, so that a game needs no JavaScript: what `src/` does, written again in C++ by hand (`native/src`), with a renderer in place of three.js. **What is there** (2026-12-26): everything of `src/` that is no browser's: people, their clothes, clips and faces, things, animals, what acts in a place (`src/world`), game builds and the GLB export ("How the C++ is written"); an interface for a game ("What a game is given"); and a renderer for people, props and animals ("The renderer"). **What is not**: the interface and the renderer do not have the world or the full build yet: a game that wants those today includes the library's own headers. Flexitect, Flexenv and Flexvis have the same, and what they share (the qualities, the description of a frame, the maths) is the same file in each. None of them needs another.

## What it has to be

- **C++20 with CMake, in `native/`.** Two targets: the core, which generates and needs nothing, and the renderer, which needs Vulkan 1.1 and no extension. No window and no engine: the game hands over its device and its command buffers.
- **The TypeScript stays the reference.** The same configuration gives the same arrays, bit for bit (`GameData`, clips, animals, props). Pictures are compared with a tolerance: two graphics cards do not agree on the last bit either.
- **No threads of its own.** A bake is a function without side effects that the game runs on whichever thread it likes, as the worker is given one now.
- **Nothing is left out for good.** The first version draws game builds (levels 0 to 3), of people, props and animals. What acts in a place (`src/world`), and the full build, 30 to 55 meshes with the skin, eye and hair shaders of `src/flesh.ts`, come after it.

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
| `parts` | every part by itself on the usual body, and the body as the part leaves it | 936 | 90 on six |
| `clips` | every clip on the usual body and on a child | 1,000 | 11 on four |
| `props` | every prop, piece by piece | 554 | 0.7 |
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

**The face** has 31 shapes, of which 11 at most are on at once and six usually (all 166 expressions). So a face is given a list of up to 12, number and weight, and the shader adds up those alone. The offsets are 4 × 16 bits in a storage buffer.

## The renderer

`native/vulkan`: `flexoid_view.h` is what a game includes, and its head shows how. `flex/` is shared with Flexitect, Flexenv and Flexvis, letter for letter Flexitect's: the frame, the shadow maps, the finish, memory and what is sent to the card. One source file of a game may include the headers of several of these libraries, each from its own folder: every shared header carries a stamp of the whole folder, copies that are the same are taken in once, and copies that differ stop the compiler. The shaders are in `glsl/`; after a change `node native/vulkan/shaders.mjs` makes `flexoid_shaders.h` of them (it wants `glslc`, a game does not), and `--check` says what is older than its GLSL (`tests/shared.test.ts`).

Without a finish (`Quality::finish` off) a picture has the same colours, if the frame says the look: `frame.look = &look`. Lines, hollows, spilt light and the brush need the whole picture and are the finish's alone.

```cpp
flexoid::View people(gpu, stage, target);
const auto knight = people.add(std::move(*person));               // what flexoid::make gave
const auto there = people.stand(knight, flex::stood({2, 0, -5}, 0.6f));
// each frame, between stage.begin and the game's own drawing:
people.pose(there, *figure->pose());
people.prepare(cmd);                                              // then shade(cmd, k) for each map, draw(cmd), glass(cmd)

const auto bag = people.add(std::move(*things));                  // what flexoid::makeProps gave
people.props(there, bag);                                         // what Pose::props names is drawn from it
const auto lies = people.stand(bag, "cup", flex::stood({1, 0.8f, -5}));   // one that nobody has
```

**Somebody who is changed while they are looked at**, at a mirror: a `Maker` on a thread of the game's makes them again without making what is as it was, `View::change` has everybody of that kind be the new one, and `Figure::change` lets the figure go on in its clip.

```cpp
// a thread of the game's; it keeps the maker for as long as the mirror is open
const flexoid::Maker maker({.levels = {1}, .clips = {"Idle"}});
auto soon = maker.make(changed);                                  // the very person flexoid::make gives
const auto warm = flexoid::Figure::make(soon->kept);              // read here, or the drawing thread reads it

// the thread that draws
const auto kept = soon->kept;
people.change(knight, std::move(*soon));                          // whoever it was is drawn until all that is seen of the new one is on the card
if (!people.changing(knight)) figure->change(kept);               // each frame, before the pose: body and pose change in one frame
```

Whoever it was is let go in the first frame that is drawn from the new one, whose wounds have been cut anew by then (`KindOn::next`, `PatchesOn::after`, `View::Inside::turn`). A change that comes while one is on the way waits behind it, and only the last of those that wait is kept, so somebody who goes through colours quicker than they can be sent sees some of them and always the last. `view --mirror top:shirt,bottom:trousers` goes through ten skins, ten colours of hair, eight of eyes, ten faces and sixteen cuts of hair, and says how long each took.

**A close shot.** The level goes by how large somebody is in the picture and by the quality, and the finest is there from `high` on. A shot that is about somebody names them: `people.hold(there, 0)` has that one figure at the finest level it was made with, whatever the quality, with what it has in its hands, until `people.hold(there, -1)`. Make it with that level (`how.levels = {0, 1, 2, 3}`), say it some frames before the cut, for it is sent then whether it is seen or not, and cut when `people.ready(there)` says so. It is for three or four at once. It is never the one left out of a crowd, and its fine level is not let go while it is held. All else stays as the quality has it: the finish, the lights, how sharp the shadows are.

What it costs on a handheld (Android 13, 1920 × 1080, 2026-12-28), one head and shoulders in the picture, or four people as far as the hips, no two alike:

| | `phone` | `low` | `medium` |
|---|---|---|---|
| one, the graphics processor, ms: not held → held | 1.0 → 2.1 | 1.5 → 2.5 | 4.7 → 5.7 |
| four | 1.2 → 3.9 | 1.9 → 4.5 | 5.1 → 7.6 |
| pictures and meshes of one on the card, MB | 2 → 31 | 7 → 31 | 7 → 31 |
| of four | 9 → 120 | 27 → 120 | 27 → 120 |

The processor does as much as before. So it is about 1 ms for the first and 0.5 for each one more, and 30 MB for each who looks different; the levels are sent one a frame, four people in four frames.

**A fault of a phone's driver** (found 2026-12-28; it was there from the first day). A card that draws in tiles goes over the corners twice, first only for where they are, and there one driver read nothing from a buffer at a place that a loop counts on. It had every face as it was made: wherever a look draws the skin in, the lips off the teeth, the brows together, there were black blocks. A PC shows nothing of it, and a comparison of whole pictures hardly does. So the shapes are now laid on one after another, written out (`EACH_MOVE` in `glsl/figures.glsl`), which costs nothing: write no loop there, and look at a face from near on a phone after a change to a `.vert`. A game with a surface of its own makes its shaders again.

**Seen from its own eyes** a figure is drawn without its head: `people.headless(there, true)`, and the camera at `Pose::eye`. The head goes, and all that is on it or hangs from it, hair and a veil down to their ends (`Piece::crown`, and what hangs on the bones in `Person::head`); its shadow stays whole, for that is drawn from the same corners by the whole list of triangles. What is left is a second list, sent the first time somebody is seen so at a level, so nobody else is drawn otherwise and no shader knows of it. Two things to know: the cape of a hood stays on the shoulders (`CAPED` in `flexoid_api.cpp`: the clothes under it were cut away as the figure was made), and the neck is open where it ends, which is seen by who looks nearly straight down. `view --who Knight --eyes 60 --headless` draws it.

**Props** go the way of the people they are with: their level, their maps, their place in the order. All of one `makeProps` are one mesh and one picture, so a prop is a range of it, and one draw a prop. A mirrored one (in the other hand) is drawn with its triangles turned round and its normals back. What bends it is a shape in the vertex shader, as a face's is; a rope, a net or a chain has bones, two for each joint, which come with `Placed::at`. One that nobody has is seen, sent and thinned by its own size.

In a frame:

1. **Posing** is the game's, on its threads: `figure->update(dt)` and `pose()`. `View::seen` says how many pixels high somebody was in the last frame, so who is far or out of sight need not be posed every frame.
2. **Who and how fine** (`prepare`). A ball about the hips, as wide as the figure can reach in any pose (`reachOf`), against the camera and each shadow map. The level goes by pixels to a metre at the figure, times the quality's `closer`: level 0 from 400, 1 from 160, 2 from 60, 3 below that; who is lower than the quality's `least` in pixels is not drawn, and what is held or worn goes with whoever has it. At a height of 1080 pixels and a view of 50° these are about 3, 7, 19 and 390 m. A figure has to pass a limit by a tenth before it gets coarser, or it would flicker.
3. **Sending.** The coarsest level of everybody first, then what is seen, largest first, so many bytes a frame (`ViewOptions.sent`). Until a level is there the next coarser one is drawn. The smaller sizes of an atlas are made by the card. Past `ViewOptions.held` fine levels that nobody was seen at for two seconds are let go. The frame in which somebody new is sent takes longer than the others: with a person or an animal of game quality 1.8 to 2.3 ms of the drawing thread instead of 0.16, of which 1.3 to 1.5 are the sending (on a PC, at the 8 MB that `sent` has when nothing is said). A smaller `sent` spreads the levels over more frames; one level is always sent whole.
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
| flat triangles (`Level::faceted`) | a pipeline of its own, `facet.vert` and `facet.frag`: a triangle is lit once, at its first corner, by the sun, the lamps and all round; a pixel only asks whether the sun gets there, and lays the paint over it (`paint.glsl`: a slope, a crease and one place in the picture of nets and dabs, all told by the triangle's own two numbers) |

A faceted person has the number 1 for all of it (no lines, and none against it), an atlas of 4 × 4 white pixels that nothing reads (in its place, set 2, is the one picture all of them are painted from: `facetPicture()`, 512 × 256 with its smaller sizes, 0.7 MB, sent with the first of them; the first call draws it, so a game with this look may call it while it loads; it need not, `View::add` does it otherwise), and corners in the same two streams, 32 bytes; what a triangle is, its first corner says, which is the provoking vertex of Vulkan. The shaders of the look are in a header of their own, `facet_shaders.h`: None of them has a `discard`, and none is to get one: on the Adreno of a handheld its being in the text at all loses the early depth test (measured elsewhere, in a game's own shader for people: 5 to 6 ms for eight of them against 0.9 without); what has holes wants a small shader of its own. `shaders.mjs` leaves a header alone whose GLSL is as it was, for another `glslc` makes other code of it, and the looks that exist are to stay as they are.

**What befalls a surface** is a game's to say: that somebody burns black, drips, turns to stone, is a ghost. It writes a text of GLSL (`glsl/surface.glsl` says which functions are asked for, `test/scorch.glsl` is one with all of them), has the shaders made with it in them into a folder of its own, and gives them to the view:

```bash
node native/vulkan/shaders.mjs --surface game/burnt.glsl --into game/burnt.h      # wants glslc, as above
```

```cpp
flexoid::View people(gpu, stage, target, {.surface = &flexoid::SURFACED, .surfaceBytes = sizeof(Burnt)});
people.picture(noise, sampler);                                   // if the text reads one
people.wear(there, &burnt, {.holes = true}, when);                // until it is told again; people.wear(there, nullptr) ends it
```

- `Burnt` is the text's own block, one for each figure that wears something. `when` is for what spreads: four numbers a bone, `a b c d`, and a place `x y z` of the figure as it was made is come to after `x a + y b + z c + d` seconds, blended as the bones move the skin. So it creeps along an arm, and does not come to all of it at once. To find them, ask for the time at the middle of what hangs on a bone and a hand's breadth to each side of it (`slopes` in `test/view.cpp`).
- The text is told where a point is in the world and where it was in the figure as that was made, before a face moved it, so a pattern goes with the body.
- `Wear` says what the renderer has to do for it: a shadow with the same holes, somebody who is seen through (their depth first, so that nobody sees into them), a line round them. What is in their hands has it on too only with `props`.
- Who wears nothing is drawn by the same shaders as ever, the same to the byte. Without `surface` no pipeline, buffer or set is made for it; with it, 40 pipelines more are made while the game loads.
- Whoever is worn for is drawn apart from those of the same build who are not: a draw more for each mesh. A line is one more, being seen through is one more, having holes is one more.
- **The blocks are uniforms**, as many to a room of 16 KB as go in (`SURFACE_ROOM`), because a card reads those far quicker than a storage buffer. So a block is laid out as `std140` says: a multiple of 16 bytes, at most 16 KB.
- **A figure of flat triangles** wears the same text: `shaders.mjs --surface` makes its shaders with the others, and a header made before there were any does not compile. The text is asked once a pixel for the colour and for the light it adds, over the triangle's own tone; `rough`, `metal` and `fine` say nothing there, as this look has no gloss.
- **`few` is for a text with much in it.** The shaders are made twice, the second time with `SURFACE_FEW` defined, and the text leaves out then what it does not call common. Who is worn for with `few` is drawn by that one. On a handheld a large shader costs far more than what it does: it takes so many registers that the card works on fewer points at once.
- **Holes are made before the painting.** What has them is drawn twice, first only how near it is, holes and all, and then its colours where the depth is the same. A `discard` in the shader that paints would have a phone's card paint all that is hidden as well, even where it is never come to. So `surfaceCut` is asked only where `holes` was said.
- `view out.png --who Knight,Knight --scorch 2.2 --eaten 0.35` shows it beside one who is untouched; `--sheer 0.8`, `--ring 0.008`, `--held` the rest.

The hologram (`src/hologram.ts`) and `PaintHold` (`src/paint.ts`) are not there.

**Looking at it:**

```bash
native/build/bin/view out.png --who Knight,anyone/7 --clip Walk --face grin --line 1.1 --quality high --check
```

It needs no window. `--props` gives a clip what it was drawn with (`--prefer longbow` something else that does as well), `--take sword,shield` puts one into the right and the left hand, `--lay cup,whip` lays some on the ground. `--check` turns the validation layer on, `--crowd 60` stands so many of them there and has them walk, `--level 2` draws that level however large it is, `--hold 0` holds everybody at the finest whatever the quality (`--hold 0/3` the first three), `--style cartoon`, `--who @mine.json` a configuration out of a file, `--hour 0 --lamp`; the head of `test/view.cpp` has the rest.

```bash
native/build/bin/view aim.png --who Hunter --gesture AimCrossbow --props --go 1.4 --slope 20 --aim 0,35 --after 1.7 --eye 3.6,1.4,1.2 --at 0,0.95,0
native/build/bin/view stairs.png --who Knight --go 1.1 --steps 0.18,0.3 --after 2.4 --eye 3.6,1.2,0.9 --at 0,0.95,0
native/build/bin/view hand.png --who Knight --watch 2,0.4,1.2 --reach R,-0.25,1.45,0.4
```

show `aim`, `ground`, `watch` and `reach`, and its source how a game calls them.

**On a phone** (Android 13, 1920 × 1080, 2026-12-26), milliseconds a frame:

| | `phone` | `low` | `medium` | `high` | `ultra` |
|---|---|---|---|---|---|
| one figure, the graphics processor | 1.1 | 1.5 | 4.5 | 4.5 | 4.5 |
| a crowd of 60, the graphics processor | 1.9 | 3.0 | 7.1 | 9.5 | 10.0 |
| of them drawn | 10 | 16 | 30 | 60 | 60 |
| triangles of them, in thousands | 50 | 81 | 151 | 433 | 481 |
| all 60 posed, one thread (whose clock follows the load: 0.6 at its full speed) | 1.3 | 1.6 | 4.8 | 5.7 | 5.9 |
| memory of the card used, in MB | 27 | 31 | 85 | 104 | 148 |

(Since then `figure.frag` has lost its two `centroid` inputs, which cost such a card 0.5 to 1.2 ms a picture at `phone` to `medium`; on a PC the time is the same to 0.03 ms. `covered` in it does what the word was there for. A game with a surface of its own makes its shaders again: `shaders.mjs --surface`.) From `medium` on most of it is the shared frame (four samples, the finish), which one figure pays as well. Pipelines take 0.4 s once. The same scenes drawn there and on a PC are 0.3 to 0.5 of 255 apart on average, and there the validation layer has nothing to say; the phone has no such layer, so `--check` stops there.

**Held against three.js** (`Knight`, `anyone(7)`, `anyone(12)` at level 1, walking, with a grin): the same shapes, paint, faces and glass. Two things are not the same. `src/ink.ts` draws the outline of a whole figure twice as wide as the lines within it; here a game asks for that (`Look::outline`, 1 unless given). And the light is the shared frame's, not the page's studio.

## The qualities

The five words (`phone`, `low`, `medium`, `high`, `ultra`) and most rows are shared. How it goes with Flexoid: an atlas is at most four times `texture` and at most 2048, which caps the level: 2 on `phone`, 1 on `low` and `medium`, 0 from `high`. Who is held (`View::hold`) is not capped. `samples` (4 at every level), `cascades` (2), `taps` (5, and 9 at `ultra`), `least`, `aniso`, `closer`, `shadow` and `lamps` mean here what they mean elsewhere. Whether there are lines is the style's to say, never the quality's.

One row of its own: people drawn at once at the most, 10, 16, 30, 60 and 120 from `phone` to `ultra` (`ViewOptions.people` says otherwise).

## How the C++ is written

By hand, for people to read: `native/src/<folder>/<file>.cpp` for `src/<folder>/<file>.ts`, function for function in the same order. **A change to a rule in `src/` is made in both, in one commit**, and `npm run native` is run. `native/src/WRITING.md` says how it is written: names, the same bits, what throws, what is kept between calls. Read it before writing there.

```bash
npm run native
```

builds it with CMake (a compiler with C++20 is needed, nothing else: no Node in a game's build), has Node make every line of the table above and of the one below from the same sources, and holds the C++ to them, eight processes at a time and more only while cores idle. What either side printed is kept in `native/build/node/kept` for as long as the program that printed it is the same, and an area is a program with no more in it than it needs: parts, animals and what is worn go by file and species, and what needs no clips is asked of a program without them (`still`; what was left out of it throws, `native/src/test/left_out.cpp`). So a change is held to what it can have changed, and every line is compared every time. `npm run native -- props people` asks for those areas alone, `-- --made` asks what was built last, `-- --again` makes everything anew. `NATIVE_BUILD`, `CMAKE_GENERATOR` and `CXX` choose another folder and another compiler. While writing, `python native/port.py check parts --match "^top " --leaves parts/tops --as tops` compiles and compares one file in seconds, and `dump` in place of `check` names the first number that differs.

| | |
|---|---|
| `native/include/flexoid.h` | all a game sees; `src/flexoid_api.cpp` is behind it, `src/tight.cpp` packs a mesh for the card |
| `native/src` | the library. `base.h` has numbers and shapes of data, `three/` the vectors, matrices, geometry and mixer of three.js that the generators use (its notice is `native/src/three/LICENSE`) |
| `native/src/leaves.txt` | what brings parts, things, clips and animals, in the order JavaScript comes to them, which is the order they are listed in; after a new file `npx tsx native/order.ts --write` |
| `native/js` | JavaScript's own functions (`sin`, `pow`, `hypot`, `round` …) to the last bit. **Shared, letter for letter, with Flexitect**, as is `native/src/kept.h` |
| `native/vulkan` | the renderer |
| `native/test`, `native/src/test` | the two halves of what is compared beyond the fingerprints |
| `native/build` | made, not kept |

Beyond the fingerprints these are compared, with lines both sides make anew each time:

| Area | What | Lines |
|---|---|---|
| `three` | what `native/src/three` took over from three.js, every method on numbers drawn by chance | 32 |
| `definitions` | every field of every part, thing, clip, preset, animal and garment of an animal | 3,206 |
| `words` | chance in every theme and world, the catalogue and its schemas, letters, configurations a language model got wrong | 215 |
| `hands` | the hand closed on things, cords, carrying, reaching, packs of things | 254 |
| `motion` | clips on other bodies, calmed, mirrored, laid over each other; locomotion, bearing, faces over time | 880 |
| `played` | builds shown again and changed while they walk, other levels, builds made on another thread, each side reading the other's packs | 74 |
| `world` | scenes: what a figure does in a place (`src/world`), sixty steps a second | 367 |
| `export` | whole GLB and glTF files, byte for byte | 790 |
| `facets` | the faceted look: game builds of presets and of people drawn by chance, arms alone, full builds, things and their packs, files, the picture they are painted from and the folds; and somebody who is changed by one maker, in ink and faceted | 118 |
| `deep` | every garment worn, ragged and torn, in every variant, at both ends of its sliders, on other bodies and under others | 8,519 |

Animals have a check of their own, `npx tsx native/test/animal-clips.ts dog` (or `all`): every breed, pattern, choice and garment, every clip of every breed, and an animal that is painted anew.

`tests/native.test.ts` sees without a compiler that no file of `src/` is without its C++, that both register the same things in the same order, and that no id is missing.

**What came of it** (2026-12-25): all 3,505 lines of the first table, all 14,330 of the second and the 682 of what a game is given are the same as Node's, with MSVC 14.44, and with GCC 11.4 under Linux; Clang 14 was asked for all of them but `deep`. GCC 13.2 (MinGW) builds it and ends its threads well (`native/src/kept.h` says why that is a question). The address and undefined behaviour sanitizers find nothing in any area but `deep`, where they were not run. The pictures of nine scenes are the same, byte for byte, as those of the version before it, which a program had made from the TypeScript.

Everything built anew takes eight and a half minutes with MSVC on a PC with 24 cores, two and a half with GCC under Linux and seven with MinGW. The library starts in 0.02 s. `npm run native` takes 24 minutes with nothing kept and eight processes, nearly all of it Node's and most of that for `deep`; for a changed clip it takes under three.

For a phone: `cmake -S native -B out -G Ninja -DCMAKE_TOOLCHAIN_FILE=<ndk>/build/cmake/android.toolchain.cmake -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-29 -DANDROID_STL=c++_static -DCMAKE_BUILD_TYPE=Release`. It builds with the NDK 29 in four minutes, and the programs in `out/bin` run from a shell on the phone; they are some 57 MB each once `llvm-strip` has been over them, nearly all of it the library. Run on a phone (Android 13, 2026-12-26): what a game is given (1,018 lines) and fourteen areas (8,369 lines, all but `deep`, `played`, `export` and the animals) are the same as Node's, and 120 threads each moved a figure and ended.

How long it takes (`Knight`, one thread, milliseconds, on a PC's fast cores the middle one of five runs in turns, on a phone of three: `door speed`, and for Node `native/test/door.ts speed`):

| | C++, MSVC | C++, GCC 13 | a phone, the NDK's Clang | Node |
|---|---|---|---|---|
| a person at level 0 | 644 | 633 | 616 | 1,800 |
| at level 1 | 323 | 310 | 315 | 883 |
| at level 2 | 287 | 271 | 292 | 1,106 |
| at level 3 | 260 | 243 | 259 | 979 |
| one more `Figure` of a build | 0.4 | 0.3 | 0.3 | 1.6 |
| a clip that was not baked with it | 1.8 | 1.6 | 1.9 | 19 |
| a hundred that walk, one frame | 1.1 | 0.85 | 1.0 | 6.9 |

So the C++ makes a person three to four times as fast as Node, and moves a crowd seven times as fast; and as many people at once as there are threads. (Windows puts a program without a window on the slow cores, where all of it takes half as long again: measure with the program held to the fast ones.)

A `Figure` is cheap enough to make in the frame it is wanted in, and a clip that was not baked with it to bake there on a PC; on a handheld such a bake is ten milliseconds and more, so a game names what it plays (`Making::clips`), and in `Making::bothWays` what it plays with `mirror` or in the left hand: the other way round is a clip of its own. The first figure of a person reads all of that (3.4 ms with 35 clips, 1.2 MB); while it is there, each further one made of the same `kept`, on whichever thread, has what was read and the clips themselves, and takes 0.35 ms.

**A game's own parts** are written in C++ as the library's are (`native/src/parts/types.h`, `registerPart`), against its own headers.

## What a game is given

`native/include/flexoid.h` is all a C++ game sees of the generators, and asks for nothing but C++20: plain structs, functions and classes in the namespace `flexoid`, with what is said of each.

```cpp
#include "flexoid.h"

const auto knight = flexoid::make(*flexoid::preset("Knight"));   // or flexoid::anyone(7), or a configuration as JSON
if (!knight) puts(knight.why.c_str());                           // nothing is thrown: an answer says why there is none
auto figure = flexoid::Figure::make(knight->kept);
figure->play("Walk");
for (;;) {
  for (const flexoid::Mark& m : *figure->update(1 / 60.0)) if (m.kind == "step") …;
  const auto pose = figure->pose();                              // bones, face, things, grips, eye, hips
}
```

- `make` takes a quarter to two thirds of a second: a thread of its own, as many at once as there are. What comes back is plain data, of no thread. (`flexoid::leave()` is of the version before, where each thread had a library to itself: it does nothing any more.) Since 2026-12-27 people come faster with the same bytes in every look, and a game changes nothing for it: on a handheld one person at levels 1 to 3 takes 0.65 to 0.79 s where it was 0.77 to 0.88, and a `faceted` one 0.65 to 1.12 s where it was 2.5 to 6.9.
- `Person.levels` has the meshes packed for the card (`native/src/tight.cpp` says how: 32 bytes a vertex, as above) and the pictures as plain pixels.
- A `Figure` is made from `Person.kept`, a few kilobytes without meshes, on whichever thread it is to live. It plays, gestures, looks, speaks and takes its things in hand. Its `seed` is what its blinks and glances come of, so that a scene goes the same way every time.
- **Going about.** `figure.go(3, 90)` has it go at 3 m/s to its left with its chest on what is before it, at any speed and any angle, until a clip is played; the game moves it by `figure.going()`, which gives the speed and the way its feet are drawn for since the last `update` (a body takes a moment to get round and up to speed), or tells it `{.now = true}` that it is moved at that already. A foot on the ground stands. `gaits()` names the clips it goes in: put them into `Making::clips`. Gestures, faces and things in hand go on over it, and `update` tells every step. `ground` and `place`, below, put its feet on slopes and stairs.
- **Ground.** `figure.ground([&](double x, double z, double from) { return land.height(x, z); })` says once how high the game's land is, and `figure.place({x, y, z}, yaw)` before every `update` where the figure is on it. From then on every foot that bears weight is within 2 cm of the ground, standing, walking or running: soles laid to a slope, each step wholly on a tread whatever the stride, the hips going on evenly. `Pose::stands` says which of the two feet bears weight. The game moves it evenly: along the slope, up a flight on the line through the middles of its treads, over a single step in a ramp a stride long. Asked some ten times an `update`, so the function should be a cheap one.
- **Striking on the move.** `CutQuick`, `StabQuick`, `HewQuick`, `StaffQuick`, `PunchQuick`, `CastQuick`, `BurstQuick` and `ChannelQuick` are drawn to be laid over the steps (`figure.gesture("CutQuick")`; `ClipOf::gesture` is `upper`): they strike within 10 degrees of straight ahead whichever way the figure goes, and `update` gives their `strike` or `launch` among the `step`s. `figure.jolt(from, much)` is a hit on somebody who is not to be interrupted: the chest and the head take it, and what plays goes on to its mark. `letGo("R")` drops the gestures that have something of that part and leaves the others.
- **Struck.** `struckFrom(from, how)` says which clip answers a blow by the side it comes from (degrees to the left of where the figure faces) and by how it lands, `"light"`, `"heavy"`, `"down"` or `"dead"`; whether it is mirrored; and whether it is laid over what plays (`Struck::over`: `gesture`) or breaks it off (`play`).
- **Blows that are seen coming.** `SmashReady`, `SmashHold`, `SmashStrike`, and the same three of `GreatSlash`, `Lunge`, `SpearThrust`, `ShieldBash`, `Tackle`, `Throw` and `Shoot`; `CastReady`, `CastHold`, `CastRelease`, the same of `CastHigh`, `CastStaff` and `CastGround` (at its `launch` the arm points at the ground 5 to 7 m ahead), and `CastBroken`. `ClipOf::blow` says of each when it lands (`at`), from when the figure is `free` again, how far it gets (`reach`, metres), over how wide an `arc`, and what lands (`by`); no figure is needed to read it.
- **Spells held as long as the rules say.** `CastGroundReady`, `CastGroundHold` and `CastGroundRelease` as above; `ChargeLow`, `ChargeMid` and `ChargeFull`, three loops told apart by the pose alone, and `ChargeRelease` (`launch` 0.2 s on); `WardReady` (up in 0.18 s), `WardHold` and `WardEnd`. The charge and the ward are gestures as well: `figure.gesture("ChargeMid")` over a walk. `MendReady`, `MendHold` and `MendEnd` are done on both knees over somebody who lies on their back (`Fallen`), `MendStandReady`, `MendStandHold` and `MendStandEnd` before one who stands; `ClipOf::with` says where the other one is.
- **Weak, hurt, bound up.** `WeakStand`, `WeakWalk` and `FaintWalk`, which begins as the walk does; `Faint`, `Fainted`, `RiseWeak`; `HurtStand` and `HurtWalk`; `figure.gesture("HoldStiff")` over a run and `"HoldSide"` over anything. `BandageArm`, `BandageSide` and `BandageThigh` each with `Ready`, `Hold` and `End`: at the `release` of the end call `Person::patched` and the cloth stays there. For another: `MendReady`, `TendHold` or `StitchHold`, `MendEnd` over `LieStill`; `MendStandReady`, `TendStandHold`, `MendStandEnd` before `HoldStill`.
- **A banner that marks a place.** `figure.play("BannerSet", {.props = true})` drives it into the ground (`strike` at 1.0 s; the last hand leaves it at the second `release`, 1.86 s), and it stands beside the figure for as long as that clip plays. From then on it is the game's: `figure.standsAt("banner")` says where in the world its foot is and how it is turned, `view.stand(kind, "banner", there)` puts one there, and `alone(things->standing, "banner", wind, time)` once a frame moves its cloth, which is three numbers. `BannerTake` has it out again, `BannerShoulder` bears it, by itself or as a gesture over a walk. `figure.wind({.speed = 5, .heading = 90})` blows into what a figure carries. Its two colours are the channels `main` and `paint` of `Prop::colors`.
- **Anything else that is set down.** `Props::standing` has every prop upright on its foot, the middle of that at the origin: a pail, a crate, a jug, a lantern, a pavise. `alone(things->standing, "lantern")` once is all it needs. What has nothing to stand on is there as it lies.
- **Wood, ore, herbs, hides.** `ChopReady`, `Chop` for as long as the game wants, `ChopEnd`; the same of `Mine` and `Gather`, 0.6 s in and 0.6 s out; and `SkinReady`, `Skin`, `SkinEnd` beside an animal that lies there (`ClipOf::world`: 0.24 m up, 0.52 m ahead), its three cuts marked `strike`. The animal afterwards is a `Person` of its own, `makeAnimal(R"({"species": "deer", "stripped": true})")`, on the same bones as the one that fell: make it beside the program while somebody is at work, `view.add` it, and draw it from then on with the pose of the same `Animal` (`AnimalOf::stripped` says what a kind is then: skinned, plucked or no other). A stroke is broken off anywhere with `figure.play("ChopEnd", {.fade = 0.15})`.
- **A knee with the weapon in hand.** `KneelArmedReady` (0.8 s), `KneelArmedHold` for as long as the game wants, `KneelArmedEnd`.
- **Giving up and running away.** `Yield`, then `YieldHold`, `YieldHard` or `YieldAfraid` for as long as the game wants, `YieldRise` or `YieldBound` and `YieldKept`; `FleeRun`, `FleeCaught`. `update` gives the `release` in `Yield` at which what was held falls. The one who binds plays `BindHands` in the same frame as `YieldBound`; `ClipOf::with` says where the two stand, `ClipOf::loopFrom` and `loopTo` which stretch may go round.
- **Out of their mind with hunger.** `StarvedIdle`, `StarvedWalk` and `StarvedRun`; `StarvedGrab` and `StarvedBite` with what each does in `ClipOf::blow`, both in their three parts as well (`StarvedGrabReady`, `StarvedGrabHold`, `StarvedGrabStrike`); `StarvedEatDown`, `StarvedEat` for as long as the game wants, then `StarvedEatUp`, or `StarvedReturn` and `StarvedDazed` for one who comes back to themselves. From there `KneesUp` has them on their feet alone, and `HandUpTake` with a hand from the one who plays `HandUpGive` in the same frame, where `ClipOf::with` says (1.07 m before them); both take 3.4 s, end 0.16 m further ahead (`ClipOf::ends`) and go over into any stand.
- **Hurt, and bandaged.** `wounds("hurt", bleeds, seed)` and `wounds("badly", …)` say what somebody has, a list of `Patch`es (`"cut"`, `"gash"`, `"stab"`, `"graze"`, `"bandage"`, each at a named place, left or right), those of "badly" beginning with those of "hurt"; a game may write its own. `view.patch(one, list)` puts them on a figure that stands in the picture, in place of what it had, and `{}` takes them off. Nothing is made again: they are cut out of the surface on a thread beside (on a PC badly hurt takes 55, 13, 6 and 3 ms at levels 0 to 3, for 11,000, 3,900, 1,800 and 650 triangles; a bandage 15, 2, 1.3 and 0.6 ms), and drawn as one mesh more for the body and one for the face, once for all who are of one kind and have the same. A game with a renderer of its own has `patched(person, level, list)`, which gives the meshes; the `Person` must have its pieces still. They bend with the skin and the cloth, take the light, the lines and the surface text as these do, and need no shader. A bandage round a thigh lies on the leg, under a skirt that hides it. The person moves with `Wounded` and `Limp`.
- **Aiming.** `figure.aim(yaw, pitch)`, in degrees to the left of where it faces and up, or `figure.aimAt(point)`, called again while the point moves. The clip or gesture that plays says what goes there, and `ClipOf::aims` names it: the barrel of a gun or a crossbow, the arm that throws or casts, both hands on a bow, the arm that strikes. A spell's arm goes over to the line around the moment it is sent off and is the clip's own before and after. It can stay set through a fight and waits while nothing plays that aims. `aimShort()` gives the degrees that were missing: a crossbow goes 60 to the left but only 15 to the right, for its chest is turned that way already, so turn the figure.
- **Looking.** `figure.watch(point)` turns the head there, eyes with it, and keeps it there: 85 degrees to a side of the chest, 40 up, 46 down, also when it lies. `watch(point, 0.5)` has the chest help, and `watch(point, 0.5, 1)` takes a second over it: the eyes first, then the head and the neck, the chest last. `lookAt` still sends the eyes somewhere of their own.
- **A face that comes slowly, and two at once.** `figure.wear({{"grief", 0.7}, {"angry", 0.3}}, 4)` is there in four seconds, evenly from the face there is, the same on every run and at any frame rate; `atEase(3)` gives it back to the clip in three. `express` stays the quick change, with the body if asked.
- **Waiting, and somebody ill.** `StandGrave` and `SitCold` go sixty seconds before anything comes again; begin a second one elsewhere in it (`play`'s `at`) and no two are alike. `LieSick` in a bed, then `LastBreath`, which stays as it ends. `SitBedside` sits on the edge of a bed 40 cm high: `ClipOf::with` says where the one in it lies, their head to the left. `LowerRope` lets a rope out hand over hand, 17 cm a second: two or four of them round a hole, each with their own end.
- **A hand to a place.** `figure.reach("R", point, weight)` brings the wrist to a point, a lever or a door, for as long as it is on; ease `weight` from 0 to 1 and back over some tenths of a second. Points for this and for the two above are in the figure's own space.
- **Hands on somebody else.** `helper.with(fallen)` once, and in every clip for two in which one has hold of the other (`HelpUpGive`, `ReviveGive`, `Drag` with `Dragged`, `BindHands`, `Cuff`, `Take` with `Give`, `Handshake`, `HighFive`) the hands go where that body really is, tall or short. `ClipOf::with` names every clip made for two with where the other stands and how long after they begin (`after`: 0.6 s for `Take` after `Give`; under 0 they begin first), and `ClipOf::answers` what else somebody can do about a clip. `figure.touch("R", other, "hand")` is hand in hand whatever the two are doing, palm to palm, and any hand is laid on a `"shoulder"`, a `"forehead"`, a `"cheek"`, a `"back"` and so on, left or right, by a `weight` that eases it in and out; a hand that is held comes to meet the one that does not reach it (`meet`; 0 for somebody who lies in a bed: their hand stays where it is and is taken there). Of a grown-up and a child the grown-up is the better one to say it for. Both are told by `place` where they stand; whoever is touched is updated first, and the poses are taken after both. `touchShort("R")` says how far it still was.
- **Somebody carried.** `child.carriedBy(mother, "arm")`: on a `"lap"`, an `"arm"`, in both `"arms"`, over the `"shoulder"`, by `"two"` (the last argument is the one who goes ahead) or `"beside"`, whatever the size of either; `carries()` names what each of them plays. The bearers are placed and updated first, the one who is carried after them; `carriedAt()` says where that one is then drawn, and the bearers' poses are taken after it. The `weight` takes somebody up from where `place` has them, and sets them down.
- **A thing between several.** `Load::make("stretcher")` (a bier, by two or four), `Load::make("bucket")` (a pail, by two) or `Load::make({handles})` for a thing of the game's own; `by(handle, figure, "R", "hand")` or `"shoulder"` says who has which handle, and `update()`, after all of them, where the thing is and each hand on its handle.
- **Among each other.** `Crowd::update(dt, bodies)` keeps bodies apart: how far each is moved aside, how much of its speed it keeps, which way its shoulder turns, and who ran into whom, with what that was as a blow. `steer` bends the way of somebody who sees the others coming. A `Footing` for each body says what a blow, a wind or a drop make of it: taken standing (`tilt`), a step or two (`clip`, and `update` for how it is carried along), or off its feet. `figure.bend(back, aside, turn, lean)` shows both on the figure. All of it is arithmetic with a few numbers a body, and needs no figure: a game that has such rules of its own leaves it out.
- **Work at a bench.** `figure.workAt("Hammer", {.height = 0.9})` says how high the top is that a clip is done at, and with `.ahead` how far before the figure, in metres, whoever works there: the face of the hammer is on that top at its `strike`, and no hand goes into it, for somebody of 1.6 m as of 1.9 m. `Hammer`, `Saw`, `Forge` and `Chisel` take 0.55 to 1.15 m; `ClipOf::heights` and `aheads` say it of every clip that can be told (`Stir`, `Slice`, `ChopLog`, `PourOut` and others). It answers with where everything then is. Each height is baked once for a person and kept, which on a PC takes 4 to 17 ms the first time. A game that knows its benches names them in `Making::worked`.
- `clips()` says of every clip what a game has to know before it plays: its marks with their times, which clip's pose it begins and ends in, whether it stays in its last one, from when to when it can go round again (`loopFrom`, `loopTo`: `play(clip, {.fade = 0, .at = loopFrom})`), who else is in it and where they stand (`with`), and what of it is laid over a gait. `Figure::pace` and `pause` fit a clip that plays to the time the game's rules have for it; every `Mark` that comes back from `update` says its own time in the clip, so how late the frame was is known (`tests/timing.test.ts`).
- **Weapons and tools of the game's own.** `Pose::grips` is where each hand has what it holds, and says how a thing is made for it: its origin in the fist, +Y along the handle out past the thumb, +Z the way the knuckles face, one mesh for both hands. `Figure::grasp("R", {0.03, 0.03})` closes the hand round a handle that thick, whatever the clip does with the fingers, and `open` lets go of it (`tests/inhand.test.ts`). For a weapon that is also worn, dress the figure in a part that keeps one (a scabbard: `hipL`) and draw the game's mesh with `Placed::at` in place of the library's: that is the same space in the scabbard and in the hand, so the clips that draw and stow it do so with the game's.

- **Props** of the library's (`props()` names all of them): `makeProps` makes the ones a game wants, some milliseconds each, for as many figures as there are; `figure->bring(things->kept)` says that it may have them. Then `take("sword", "R")` puts one into a hand, `play("Drink", {.props = true})` has a clip played with what it was drawn with, from the moment the hand takes it up to when it lets go, and `Pose::props` says where each is, how far it is bent, and where the bones of a rope are. `ClipOf::hands` says what a clip has in which hand and what would do as well (`prefer`). A bow is drawn as its string is pulled, the wheels of a barrow turn, a lid stays where `work` puts it.

- **Animals.** `makeAnimal(R"({"species": "boar", "breed": "warthog"})")` gives a `Person` like any other, which the renderer draws beside people with the same light, shadows, styles and surface texts; `animals()` says what kinds there are and what may be said of each. What moves is an `Animal`, made from the `Person.kept`:

  ```cpp
  const auto boar = flexoid::makeAnimal(R"({"species": "boar"})", {.clips = {"Walk", "Run", "Charge", "Gore", "Die", "Dead"}});
  const auto one = flexoid::Animal::make(boar->kept);
  one->play("Gore");
  for (const flexoid::Mark& m : *one->update(1 / 60.0)) if (m.kind == "hit") …;
  one->watch({1, 1.5, 4});                          // eyes, head and neck
  people.pose(there, *one->pose());                 // bones, eye, hips, and `places`: mouth, neck, saddle …
  ```

  It plays what was kept and nothing else, because a clip is baked on the very body it is for: name the clips in `Making::clips`, or leave that empty and have all of them (one to three megabytes). `Animal::clips()` says how long each takes on this animal, how fast it goes, which marks it has and what it goes on `into` by itself. Its bones are its own (`Animal::bones()`), and the four numbers a bone that `View::wear` takes are in their order. A herd is one `makeAnimal`, and an `Animal` and a `stand` for each.

- **Fighting animals.** Those on four legs have their attacks in three parts (`docs/ANIMALS.md`, "A fight"), so that a wind-up lasts as long as the game's rules have it:

  ```cpp
  one->play("LungeReady");                          // goes on into LungeHold by itself, which goes round
  …                                                 // when the time has come:
  one->play("LungeStrike", {.fade = 0.08});         // ClipOf::blow: when it lands, when it is over, how far and how wide
  one->flinch(90);                                  // struck from its left: over whatever plays, and that goes on
  one->play("ChargeRun", {.fade = 0.1});            // out of ChargeHold, for as long as it has far to go; then out of any moment of it
  one->play("ChargeWall", {.fade = 0.05});          // or "ChargeEnd": it ran past. From the wall it goes on into Dazed by itself
  one->condition("badly");                          // from now on it limps and holds itself low; "hurt", "whole"
  people.patch(there, *flexoid::wounds("badly"));   // and it is seen to: open and dry, or bleeding
  ```

  A pack: `{"species": "palejaw", "breed": "grown"}`, or `"yearling"`, `"lead"`, `"young"`; and `"pattern": "cold"` for one without blood in it. One that is fought by many: `{"species": "gatebreaker"}`, `"old"`, `"cow"`, `"calf"`; `condition` breaks its horns and the slabs of its back off, and `ClipOf::blow.to` says of `KickStrike` that it goes behind it.

  `Animal::body()` says how high, long and wide it is, the speed of each gait with the tightest circle it goes round at that, how far over `Pose::hips` a bar hangs clear of it, and what can be hit: capsules by name (`head`, `neck`, `body`, `legs`, `tail`, `wing`), each with its bone, whose matrix in `Pose::bones` puts it to where it is. The place `aim` in every pose is the point to lock on to. The clips it plays where it is hurt are kept as all others are: `IdleHurt`, `IdleBadly`, `WalkBadly`, `RunBadly`.

`native/test/door.ts` and `door.cpp` put four people and their figures through the same things on both sides, and ten animals after them (`npm run native -- door`; `door animals` those alone, `door animals all` one of every kind).

## Not decided

- Something for the feet to stand on at `phone`, which has no shadows.
- Compressed atlases. A quarter of the memory, but the game would have to compress them itself as it makes them.
- Skinning once a frame in a compute shader in place of in each pass. It saves work where there are several cascades, and costs memory and a pass before all others. To be measured against the plain way.
- Where memory comes from: blocks of its own, or asked of the game.

## Not measured

What the library adds to a game's size: `prints.exe`, which has all of it and its tests, is 55 MB with MSVC. The full build in a frame of the renderer, which does not draw it yet.

