# How a file of clips is written in C++

`../WRITING.md` holds here too. A file `src/anim/x.ts` becomes `anim/x.h` and `anim/x.cpp`, all in `namespace fx::anim`.
Compile it with `python native/port.py cc anim/x.cpp`; its clips are compared with
`python native/port.py check clips --match '^usual (Nod|Wave)$' --leaves "" --as x`, and `dump` says where one differs.

```ts
KneelBoth: { label: 'Kneel on both knees', group: 'Basics', duration: 7, loop: true,
  fn: (() => {
    const look = looks(7, [1.4, -5, 6], [5.8, 0, 0]), k = curve([[0, 0], [0.5, 1], [7, 0]]);
    return (p: Pose, t: number, u: number) => {
      const b = breath(u, 2);
      p.hips(0, -0.5 - 0.004 * b, 0.02 * k(t), 3);
      for (const side of ['L', 'R'] as const) {
        p.arm(side, { ...REST, wrist: [-14, 0, 0], shrug: 1.4 * b });
        p.reach(side, { at: [0.105, -0.17, 0.13], space: 'hips', elbow: [0.7, -1, -0.5], roll: -70 });
      }
      p.fingers('both', 0.25);
      p.foot('L', { x: 0.085, z: -0.65, pitch: 75, yaw: -3 });
      p.grip('R', { fwd: [0, 0.25, 1], up: 'other', mix: b });
      lookWith(p, look(u), 0.15, 0);
```
```cpp
const Named<ClipDef>& STORY() {          // one function for each table of the file, declared in its header
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    d["KneelBoth"] = {.label = "Kneel on both knees", .group = "Basics", .duration = 7, .loop = true,
      .fn = [] {
        const auto look = looks(7, {{1.4, -5, 6}, {5.8, 0, 0}});
        const Curve k = curve({{0, 0}, {0.5, 1}, {7, 0}});
        return [=](Pose& p, double t, double u) {      // or (Pose& p, double t), or (Pose& p)
          const double b = breath(u, 2);
          p.hips(0, -0.5 - 0.004 * b, 0.02 * k(t), 3);
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 1.4 * b, .wrist = V3{-14, 0, 0}}));
            p.reach(side, {.at = {0.105, -0.17, 0.13}, .space = "hips", .elbow = {0.7, -1, -0.5}, .roll = -70});
          }
          p.fingers(both, 0.25);
          p.foot(L, {.x = 0.085, .z = -0.65, .pitch = 75, .yaw = -3});
          p.grip(R, {.up = "other", .fwd = {0, 0.25, 1}, .mix = b});
          lookWith(p, look(u), 0.15, 0);
        };
      }()};
    return d;
  }();
  return all;
}
```
- **Fields go in the order of the struct** (`gait.h`, `pose.h`), whatever the order in TypeScript; what is not said is left out, and is 0 or empty. `ArmPose`: raise, swing, fwd, twist, elbow, shrug, wrist. `FootPose`: x, y, z, pitch, yaw, free, knee. `Reach`: at, space, point, along, tip, out, hand, from, elbow, roll, mix, plant. `GripAim`: up, fwd, face, free, freed, lead, mix, flat, stowed.
- `L`, `R`, `both` are the hands (`Hand`); `p.reachL`, `p.curl[side]`, `p.over[side]`, `sided(side, LeftFoot)` for `${side}Foot`. No local may be called `L`, `R`, `both`, `floor` or `sin`, and nothing in an unnamed namespace may have a name of `fx::anim`.
- `{ ...REST, shrug: 5 }` is `rest({.shrug = 5})`, `{ ...a, swing: 3 }` is `armWith(a, {.swing = 3})`, any other spread `but(f, [&](FootPose& x) { x.yaw = 9; })` (all `story.h`).
- `undefined` is `{}` for an `Opt`; `Opt<V3>` wants `V3{…}`. `[t, v][]` is `List<V2>`; a tuple a function gives back is a `V2`, `V3` or a small struct, taken apart with `const auto [a, b] = …`.
- Kept lambdas capture `[=]`, never `[&]`, and hold no pointer or view. Module scratch (`_v`, `_chest`) becomes locals.
- Same brackets, same order of sums: `a + b + c` stays so. Write `1.0 / 3`, never `1 / 3`. `sin`, `pow`, `hypot`, `max` are those of `fx`.
- The clip's `hands`, `world`, `seat`, `marks`, `gesture` and `works` that `clips.ts` sets are set in `clips.cpp`, not in your file.
- `weigh`, `looks`, `shifts`, `breath`, `lively`: `living.h`; `flight`, `settle`, `late`, `GRAVITY`, `LEG`: `weight.h`; `stride`, `strideThrown`, `leapFrom`: `gait.h`.
## What other files read from yours
- Tables of marks, places, parts and tossed things are functions like the clips': `const Named<List<ClipMark>>& X_MARKS()`, `const Named<List<ClipPlace>>& X_PLACES()`, `const Named<List<GunWork>>& X_PARTS()`, `const Named<List<ClipToss>>& TOSSED()`; a mark is `{0.4, "step", LeftFoot}`.
- A table of times is `inline constexpr struct { struct { double beat = 1.15; } Churn; … } TRADES;` in the header. Generic names of one file alone (`view`'s `on`, `path`, `hand`, `fr`) are in a namespace of its name, `fx::anim::view`.
- `clips.cpp` calls each table by its name in TypeScript; until a file is there its clips are left out.
