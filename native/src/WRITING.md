# How the C++ is written

The library by hand in C++20: `native/src/<folder>/<file>.h` and `.cpp` for each `src/<folder>/<file>.ts`, name for name and function for function, in the same order, so that a change in the one is found at once in the other. The TypeScript is the reference: what is made has to be the same to the last bit, and `native/port.py` says at once where it is not.

It is C++ as somebody would write it who knows the language: structs with typed members, plain functions, lambdas, `std::vector`. No value that may be anything, no imitation of JavaScript, nothing left out, no placeholder. The comments that say why come along. It is written, not made by a script: only a table of plain numbers may be copied by one.

## Names

Everybody writes against headers somebody else is writing at the same time, so a name follows from the TypeScript alone:

- **Namespaces** by folder: `src/core` and `src/*.ts` are `fx` itself; `src/body` is `fx::body`, `parts` `fx::parts`, `anim` `fx::anim`, `props` `fx::props`, `game` `fx::game`, `animals` (all folders in it) `fx::animals`, `world` `fx::world`. What a file does not export is in an unnamed namespace.
- **Functions, fields, constants, types**: the same name, letter for letter. Three.js's types are short: `Vec2 Vec3 Vec4 Mat3 Mat4 Quat Euler Color Box3 Sphere Geometry`, in `three/math.h` and `three/geometry.h`, with three.js's method names. They are values: `const p = v` in TypeScript is another name for the same vector, `Vec3 p = v` is a copy. Where something is changed through such a name, take a `Vec3&`. A method that returns `this` returns a reference: `Vec3 d = a.clone().sub(b);` and never `auto& d = …`.
- **An interface** is a struct of the same name with the fields in the same order, so that it can be written `{.from = 0.2, .cols = 8}`. A field that may be missing is `Opt<T>`, or has its default in the struct where that is the same everywhere. `number | ((x: number) => number)` is `Of<double(double)>` (`base.h`), `[number, number]` is `V2`, a `Record<string, T>` `Named<T>`, a `Record` over a fixed set of names a `std::array` by an enum or a struct.
- **A union of words** is an `enum class` where it is a closed set the code switches on (`Bone`), and a `Str` where a game or a config may say it (ids, slots, tags, channels, colours).
- **Bones**: `enum Bone : uint8_t { Root, Hips, … }` in `core/bones.h`, so `rigid(Head)`; `boneOf("LeftHand")` where the name is put together, `boneName(b)` back.
- **Options and results** go by `const T&` and by value. A `Skin` is `std::array<float, BONE_COUNT>`; `const Skin&` in, `Skin&` for an `out`. A parameter `Skin | ((p: Vector3) => Skin)` is `const SkinAt&` (`core/builder.h`), which both turn into by themselves.
- **What registers itself when it is imported** has a function instead: `void bring_parts_tops()` for `parts/tops.cpp`, called from the order in `leaves.txt`. Nothing runs before `main`.
- **What throws** throws `Refused` with the same words.

## The same bits

- The same operations in the same order, with the same brackets. `a * b * c` is not `a * (b * c)`; `x / 2` may be `x * 0.5`, `x / 3` never `x * (1 / 3)`.
- **Numbers are `double`.** Counts and places in a list are `int`; where one is divided or multiplied into a fraction, write `double(i) / n`. An `int / int` that should have been a fraction is the commonest mistake there is: read each file once more for it alone.
- A `Float32Array` is `Floats`: what is stored goes through a float, what is read back is that float as a `double`. Reckon in `double` (`double(a[i]) * b`, never `float * float`), and store with `float(x)`.
- `sin cos exp pow hypot round max min` and the rest are those of `fx` (`base.h`), never `std::`; `**` is `pow`. `x || y` of numbers is `either(x, y)`. `Math.floor(x) | 0` and the like: `toInt`. `a % b` of doubles is `mod`.
- `sort` is `std::stable_sort`. A `Map`, a `Set` or an object is gone through in the order things were put in: `Named`, or a vector beside an `unordered_map`.
- C++ does not say in which order the arguments of a call are worked out. Two calls that draw from the same random numbers go into two lines.
- **No state between calls.** The scratch vectors at the head of a TypeScript file are locals here. A cache is a `static thread_local PerThread<T>` (`base.h`; a plain `thread_local` with a destructor breaks the heap when a thread ends, built by MinGW's GCC), or filled once and never changed (`static const`). A game builds on several threads.
- A lambda that is kept (in a struct, a list, a return value) takes what it needs by value (`[=]`); one that is only called may take it by reference (`[&]`).

## Working

```bash
python native/port.py cc parts/tops.cpp                     # compiles it alone: a few seconds
python native/port.py check parts --match '^top ' --leaves parts/tops --as tops   # makes those lines and holds them against Node's
python native/port.py dump parts --match '^top Doublet' --leaves parts/tops --as tops   # and says which number is the first that differs
```

- **By hand.** No script turns TypeScript into C++, not for a draft either. Only a table of plain data (colours, breeds, presets, numbers) may be carried over by a throwaway script, and is read through afterwards.
- Write the headers of all your files first, with everything they export, so that others can compile against them. Then the bodies.
- Touch only your own files. A fault in somebody else's header or body: tell whoever gave you the work what it is and what it should be, and go on with the rest. (`base.h` is read by every file: a change to it has everybody compile everything again.)
- Compile a file as soon as it is written, and go on writing while something runs. Do not wait for others: what does not compile yet because a header is missing is compiled later.
- **Compare before the rest is there**: what nobody has written yet is given a stand-in when the test program is linked. It stops only the lines that call it, and `check` says its name (`not written yet: …`). A file that does not compile is taken as it last did.
- A line that differs: `dump` first, then think. The first number that differs says which piece and where on it.

## Who gives what

`base.h` numbers and shapes of data · `three/` vectors, matrices, geometry, the mixer · `core/builder.h` `Sink`, `loft`, `sweep` · `core/prims.h` `ball`, `lathe`, `box` · `parts/types.h` `Ctx`, `PartDef`, `registerPart` · `parts/util.h` what garments are made of · `props/base.h` props · `anim/pose.h`, `anim/gait.h` clips · `animals/kit.h`, `animals/types.h` animals · `test/hash.h`, `test/prints.cpp` the lines that are compared. Geometry has typed arrays (`position`, `normal`, `uv`, `color`, `skinIndex`, `skinWeight`, `index`) and no attributes by name.

## Decided while writing

- **The scene** is `three/scene.h` (the three writer): `Object3D` (name, position, quaternion, scale, matrix, matrixWorld, visible, `Object3D* parent`, `List<std::shared_ptr<Object3D>> children`, add, remove, traverse, getObjectByName, updateMatrix, updateWorldMatrix(parents, children), updateMatrixWorld, localToWorld, worldToLocal, getWorldPosition, getWorldQuaternion), `Group`, `Joint : Object3D` (three.js's Bone: `Bone` is our enum), `Mesh : Object3D` (`std::shared_ptr<Geometry> geometry`, `std::shared_ptr<Material> material`, `Doubles morphTargetInfluences`, `Named<int> morphTargetDictionary`), `SkinnedMesh : Mesh`. Functions take them as raw pointers, whoever builds them owns them by `shared_ptr`. Other headers forward-declare them.
- **`Material`** is a struct of plain data in `materials.h` (the look writer). **Textures** in `textures.h` (the look writer): `struct DataTexture { std::vector<uint8_t> data; int width, height; bool srgb; bool repeatS, repeatT; int anisotropy; Str name; }; using Texture = std::shared_ptr<DataTexture>;`, `Texture tex(std::vector<uint8_t> data, bool srgb, int size = SIZE)`, `std::vector<uint8_t> normalsFromHeight(const Floats& h, int w, int hgt, double strength, bool wrap = true)`.
- **`parts/types.h` includes** `parts/skirt.h` (SkirtOpts, SkirtLines, Sewn), `parts/tear.h` (Tears, Limb), `parts/floor.h` (Floor) and `parts/lie.h` (Trunk), since a `Ctx` holds them. Those four do not include it and forward-declare `struct Ctx; struct Cover; struct PartDef;` in `fx::parts`.
- **Words**: `SlotId`, `MatKind`, `CarryId`, `PropId` are `Str`. A tube's name is `enum class TubeName` (`core/rig.h`); `tubeOf("arm" + side)` where it is put together, and a tube is `rig.tubes.legL` or `rig.tubes[name]`. What takes a tube in the clothes (`AnyTube`, `Cover`) takes the word as well: `"legL"`. `'L' | 'R'` is `Hand` (and `Side`, the same type), an enum in `core/bones.h` with `letter(h)`, `leftRight(h)` and `other(h)`: everywhere, in the body, the clothes and the clips; `enum class Finger` and `enum class Phalanx` in `core/bones.h`.
- **A name several garment files export** (`near`, `on`, `buckle` …) is in a namespace named after its file: `parts::hair::near`, `parts::gear::on`, `parts::boots::buckle`. Those of the helper files stay in `fx::parts`. The same goes for species and clips.
- **What a spread brings into a definition** (`...filed('sail europe')`) is one member with a type of its own: `.filed = filed("sail europe")`.
- **A callback that ignores its last arguments** may leave them out: `Fn` and `Of` take `[=](double k) { … }` where `(k, theta, t)` is asked for.
- **`Tube`** gives back what TypeScript writes into an `out`: `Ring r = tube.ring(t); Vec3 p = tube.point(r, theta); Vec3 q = tube.pos(t, theta);`. `surf` and `surfOn` write into their two.
- **A `Sink`'s** `forms`, `small` and `moving` are `Doubles` (they hold sizes), `grids`, `frame`, `pockets`, `loose`, `shown`, `firm` lists of `int`; a tone is set by `sink.tone(vertex, v)`.
- **`hold.h`** (the props writer) does not include `anim/pose.h`, which includes it and `carry.h`; only `hold.cpp` does. `anim/pose.h` has the short `L`, `R` (`Hand`) and `both`: `p.arm(L, {.raise = -70})`. What `hold.ts` calls `Girth` is `FistGirth`, since a sweep's thickness is `Girth` (`core/builder.h`).
- **`userData`** of a scene's objects is `std::shared_ptr<UserData>` (`userdata.h`, the props writer; null where nothing was said, `said(object)` makes it). A `Geometry` has its own few typed fields.
- **`clamp`** is that of `core/math.h`; three.js's is `three::clamp`.
- **Morph targets** of a `Geometry`: `struct Morph { Str name; Floats position, normal, color; }; List<Morph> morphs;`, relative, the lists empty where there are none.
- **`letters.h`** (`unmarked`) is the look writer's.
- **Skirts**: a spread over a skirt's options is `skirt(c, "trim", shape.with({.range = V2{0.95, 0.99}, .extra = 0.0022, .lip = 0}))`; `...OWN_THIGH` and `...HIP_LENGTH` are `ownThigh({…})` and `hipLength({…})`. `Facets` is in `parts/floor.h`, `Limb` (`torso, arm, leg`) in `parts/tear.h`; `floorOf` gives an `Opt<Floor>`.
- **`limbs.h`** is there: `Missing` has `leg`, `hand` (`Opt<Hand>`) and `legAt`, `handAt` (`Str`, empty where unsaid); a `Stump` points to the tubes of the rig it was made for, so that rig stays where it is.
- **A `Rig` stays where it is** while a `HipSkin`, `ShoulderSkin`, `ShoulderBlend`, `Solid`, `Nape`, `Lower` or `Stump` made from it is in use: they point to its tubes. It belongs to one thread (its muscle tables fill at first use). `seat.ts`'s `Hips` is `HipsSolid`, since `Hips` is a bone.
- **A lambda does not use a name of a structured binding.** `for (const auto& [name, x] : all) run([&] { name … })` is refused by Clang up to 15, though GCC and MSVC take it: write `for (const auto& e : all)` and `e.first`, or name a copy, `[&, name = name]`.
- **Include what you use**, `base.h` too: the quick build puts it in front of everything and hides that it is missing. A header starts with `#include "base.h"` or a header that does.
- **A lambda that is kept captures by value.** What is handed to `c.loft`, `trouserLegs`, `patch`, `band`, `ridge`, `bodice`, or put into a def, is called again after the part's build has returned (tears, floors, tucks): `[=, &c]` (a bare `[=]` would copy the whole Ctx, or a Tube that is held by reference; for those a pointer, `const Tube* leg = &c.t.legL`). `[&]` there reads a dead stack, and only a torn garment shows it.
- **A lambda that is kept asks how worn the garment is when it is called, if the TypeScript does.** `c.ragged` and `c.torn` are of the part that is being built at that moment. A `hemFn` or `over` of a skirt is called again by the apron or the top that lies on it, and `from`, `to`, `offset` and `warp` of `c.loft` once more at the very end, when loose threads are drawn: by then another part is being built, or none. So where the TypeScript has `c.ragged` inside such a lambda, write `[=, &c]` and `c.ragged()` inside, not `[ragged = c.ragged()]` nor a `const` worked out before it. (Where the TypeScript works it out before, so does the C++. What is only called on the spot, as by `lathe`, `brim`, `curtain` or `strokes`, may have it either way.)
- **A `std::initializer_list` is a way of handing over, never of keeping.** As a member of a table's row its list is gone in Microsoft's build, without a word: a `List`, or an array.
- **A `constexpr` pointer to a function is not used in a lambda** (`constexpr auto at = between;`): Microsoft's compiler refuses it there. And what `c.sides` calls takes a `SideBone bone`, not an `auto`: with that the compiler itself breaks down on some.
- **A list of two words has single braces**: `.walks = {"labourer", "guard"}`. With double braces it compiles too, is read as one string between two pointers, and stops or crashes at the start (`basic_string::_M_create`). `{{"age", "chick"}}` is right only for a name with its value (`Named<Str>`).
- `guide({.skin = ...})` keeps its `skin` until the hair is combed: by value, like the lambdas above.
