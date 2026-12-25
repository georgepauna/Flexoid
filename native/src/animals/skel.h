#pragma once
#include "../core/bones.h"
#include "../three/math.h"

// ---- how a species is written ------------------------------------------------------------------------------------------------------------------
// (for whoever writes a file of species/ or of a family of them; `species/dog.cpp` and `canids.h` are the examples)
//
//  * Everything of a species' own is in an unnamed namespace inside `fx::animals`; at the end stands
//    `namespace fx { void bring_animals_species_dog() { animals::registerSpecies({...}); } }`.
//    What a family file exports is in a namespace of its own by the file's name, `fx::animals::canids`, as families have many names in
//    common; a species says `using namespace canids;`. The clips of a plan are in `quadruped_clips`, `bird_clips`, …
//  * `Pt` is `V3 | Vector3`, also as an option that may be missing; `Pts` a list of them: `k.cord("rope", {k.j("Head"), p, {0, 1, 0}}, 0.01)`.
//  * `Rec<T>` is `Record<string, T>`: `t.body["head"]`, `c["dark"]`, `a.gaits["walk"]`. What may not be there: `c.find("rim")`.
//  * `Radius` is `number | [a, b] | [a, b, c]`, `Two` is `number | [a, b]`: `.r = 0.05`, `.r = {0.05, 0.04}`.
//  * `[a, ...list, b]` is `listOf<Str>("Hips", list, "End")`, `Array.from({ length: n }, (_, i) => …)` `filled(n, [&](int i) {…})`, `list.map(f)` `mapped(list, f)`.
//  * `for`, `not`, `short` are words of C++: `for_`, `not_`, `short_`.
//  * What a `WeakMap<Traits, Build>` holds: `const Build& build(const Traits& t) { return t.kept.get<Build>([&] { … return m; }); }`.

namespace fx::animals {

/** A list of what is said one by one and of whole lists: `[a, ...b, c]`. */
template <class T, class... A> List<T> listOf(A&&... parts) {
  List<T> out;
  auto put = [&](auto&& p) {
    if constexpr (std::is_convertible_v<decltype(p), T>) out.push_back(static_cast<T>(std::forward<decltype(p)>(p)));
    else for (const auto& e : p) out.push_back(static_cast<T>(e));
  };
  (put(std::forward<A>(parts)), ...);
  return out;
}
/** `Array.from({ length: n }, (_, i) => make(i))` */
template <class F> auto filled(int n, F make) {
  List<std::decay_t<decltype(make(0))>> out;
  out.reserve(n > 0 ? n : 0);
  for (int i = 0; i < n; i++) out.push_back(make(i));
  return out;
}
/** `list.map((e) => …)`, or `(e, i) => …`. */
template <class C, class F> auto mapped(const C& all, F make) {
  auto one = [&](const auto& e, int i) { if constexpr (std::is_invocable_v<F&, decltype(e), int>) return make(e, i); else return make(e); };
  List<std::decay_t<decltype(one(*std::begin(all), 0))>> out;
  int i = 0;
  for (const auto& e : all) out.push_back(one(e, i++));
  return out;
}

/** Names and what stands under them, of which one is asked for that has to be there. */
template <class T> struct Rec : Named<T> {
  using Named<T>::Named;
  Rec() = default;
  Rec(const Named<T>& n) : Named<T>(n) {}
  /** (one that is not there is made in a table that may be changed, and refused in one that may not) */
  T& operator[](std::string_view name) { return Named<T>::operator[](name); }
  const T& operator[](std::string_view name) const { return this->at(name); }
};

/** `V3 | Vector3`, or nothing where one may be missing. */
struct Pt {
  double x = NaN, y = 0, z = 0;
  constexpr Pt() = default;
  constexpr Pt(std::nullopt_t) {}
  constexpr Pt(double x, double y, double z) : x(x), y(y), z(z) {}
  constexpr Pt(const V3& p) : x(p[0]), y(p[1]), z(p[2]) {}
  constexpr Pt(const Vec3& p) : x(p.x), y(p.y), z(p.z) {}
  /** Whether it was said. */
  constexpr explicit operator bool() const { return x == x; }
  constexpr operator Vec3() const { return {x, y, z}; }
  constexpr V3 v() const { return {x, y, z}; }
  constexpr double operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
};
/** `(V3 | Vector3)[]` */
struct Pts : List<Vec3> {
  Pts() = default;
  Pts(std::initializer_list<Pt> l) { reserve(l.size()); for (const Pt& p : l) push_back(p); }
  Pts(const List<Vec3>& l) : List<Vec3>(l) {}
  Pts(List<Vec3>&& l) : List<Vec3>(std::move(l)) {}
  Pts(const List<V3>& l) { reserve(l.size()); for (const V3& p : l) push_back(Vec3(p)); }
  Pts(const List<Pt>& l) { reserve(l.size()); for (const Pt& p : l) push_back(p); }
};
/** `number | [number, number]`, or nothing. A single number stands for both. */
struct Two {
  double a = NaN, b = NaN;
  constexpr Two() = default;
  constexpr Two(std::nullopt_t) {}
  constexpr Two(double v) : a(v), b(v) {}
  constexpr Two(int v) : a(v), b(v) {}
  constexpr Two(double a, double b) : a(a), b(b) {}
  constexpr Two(const V2& v) : a(v[0]), b(v[1]) {}
  constexpr explicit operator bool() const { return a == a; }
  constexpr double operator[](int i) const { return i == 0 ? a : b; }
};

/**
 * What a file keeps by an animal while that lasts, one of each type: a `WeakMap<Traits, Build>` and the like. A copy of
 * what it hangs on starts with none.
 */
class Kept {
  struct One { const void* of; std::shared_ptr<void> what; };
  mutable List<One> all;
  template <class T> static const void* key() { static const char k = 0; return &k; }
 public:
  Kept() = default;
  Kept(const Kept&) {}
  Kept& operator=(const Kept&) { all.clear(); return *this; }
  /** (what is moved is still the same one) */
  Kept(Kept&&) = default;
  Kept& operator=(Kept&&) = default;
  template <class T> T* find() const { for (const One& o : all) if (o.of == key<T>()) return static_cast<T*>(o.what.get()); return nullptr; }
  template <class T> T& set(T v) const {
    auto p = std::make_shared<T>(std::move(v));
    for (One& o : all) if (o.of == key<T>()) { o.what = p; return *p; }
    all.push_back({key<T>(), p});
    return *p;
  }
  /** What is kept, made first if there is none. */
  template <class T, class F> T& get(F make) const { if (T* t = find<T>()) return *t; return set<T>(make()); }
};

/** A place in the side view, for what lies on the middle line: [y, z]. */
using YZ = V2;

/** A leg as the solver has it: its joints from where it hangs on the trunk to the ball of the foot, and the toe. */
struct LegDef {
  /** FL, FR, HL, HR on four legs; L and R on two; L1, R1, L2 … on more. */
  Str id;
  /** 1 or -1 */
  int side = 1;
  /** 'fore' legs hang on the chest, 'hind' legs on the hips; a leg of six or eight is 'mid'. */
  Str kind;
  /** From the hip (or the shoulder) down: every bone but the toe. The first two at least. */
  List<Str> bones;
  /** The bone whose joint is the ball of the foot: what is put on the ground. */
  Str toe;
  /** The shoulder blade, which goes with a foreleg's swing ("" for none). */
  Str blade;
  /** How much of a leg's folding each joint after the first takes. Default 1 each. */
  List<double> fold;
  /** Which way a joint bends that is (nearly) straight at rest: the axis its lower bone turns about to fold. */
  Pt axis;
};

/** What the pose language calls by name: chains of bones from the trunk outward. "" is none. */
struct Roles {
  /** The trunk ahead of the root bone, and behind it, from the root outward. */
  List<Str> front;
  List<Str> back;
  List<Str> neck;
  Str head;
  Str jaw;
  List<Str> tail;
  /** Pairs, named without their side: ears from the root outward, eyes, upper lids. */
  List<Str> ears;
  Str eye;
  Str lid;
  /** A wing from the shoulder outward, without its side. */
  List<Str> wing;
};

Str otherSide(std::string_view n);

/** Which place in a skeleton a name has, -1 for none. */
class BoneIndex {
  struct Hash { using is_transparent = void; size_t operator()(std::string_view s) const { return std::hash<std::string_view>()(s); } };
  std::unordered_map<Str, int, Hash, std::equal_to<>> of;
 public:
  int operator[](std::string_view name) const { const auto f = of.find(name); return f == of.end() ? -1 : f->second; }
  void put(std::string_view name, int i) { of[Str(name)] = i; }
};

/**
 * An animal's skeleton as it stands: joints by name, in reference units (an animal about 1 long or high, whatever its
 * real size), +Y up, facing +Z, its left at +X. Every bone lies unturned at rest. The first is the root.
 */
class Skel {
 public:
  List<Str> names;
  List<int> parent;
  List<Vec3> at;
  BoneIndex index;
  List<LegDef> legs;
  /** The line the left eye's upper lid turns about to shut (the right one's is its mirror image): `Kit.eye` sets it by the way the eye looks. */
  V3 lidAxis{1, 0, 0};
  /** It hangs in the water and has no ground to stand on: a fish, a squid. */
  bool afloat = false;
  /** It lives on the bed of the water, which is its ground, y = 0: an octopus, a sea slug. (For all others y = 0 is the surface in a clip of the kind `water`.) */
  bool bed = false;
  Roles roles;
  /** What the files of its clips and its species keep by it (`WeakMap<Skel, …>`). */
  Kept kept;

  Skel& bone(const Str& name, const Str& parent, const V3& at);
  /** The root. */
  Skel& bone(const Str& name, std::nullptr_t, const V3& at) { return bone(name, Str(), at); }
  /** The bone on both sides: `at` is the left one's place. A parent that is itself a pair is named without its side. */
  Skel& pair(const Str& name, const Str& parent, const V3& at);
  bool has(std::string_view name) const { return index[name] >= 0; }
  /** Where a joint is, as numbers. */
  V3 j(std::string_view name) const;
  /** Bone weights by name. */
  Skin skin(const Named<double>& w) const;
  bool isUnder(std::string_view name, std::string_view above) const;
  /** Where a joint is, as a vector (`at[index[name]]`). */
  const Vec3& where(std::string_view name) const;
};

/** The joints of an animal on four legs as they are seen from its left side, [y, z] each; `x` is how far out a leg stands. */
struct QuadJoints {
  /** The root, in the middle of the back; the loin and the hips behind it, the chest ahead of it. */
  YZ body{};
  YZ loin{};
  YZ hips{};
  YZ chest{};
  /** From the root of the neck to just before the head. */
  List<YZ> neck;
  YZ head{};
  /** The jaw's hinge. */
  YZ jaw{};
  /** From the root of the tail to its end: one bone less than points. */
  List<YZ> tail;
  /** `x` where the leg hangs, `foot` where it stands (default: the same). */
  struct Fore { double x = 0; Opt<double> foot; YZ blade{}, shoulder{}, elbow{}, wrist{}, ball{}; } fore;
  struct Hind { double x = 0; Opt<double> foot; YZ hip{}, knee{}, hock{}, ball{}; } hind;
  Pt eye;
  /** The root of the ear, its middle and (not a bone, only where it points) its tip. */
  List<V3> ear;
};

/** The skeleton of an animal on four legs. */
Skel quadruped(const QuadJoints& q);

/** Factors on lengths, for `shaped`. */
struct QuadShape { double legs = 1, trunk = 1, neck = 1, tail = 1, head = 1, wide = 1; };
/**
 * The same joints with other proportions: `legs`, `trunk`, `neck`, `tail` as factors on lengths, `head` on the head's
 * own size (what sits on it goes with it), `wide` on how far apart the legs stand. The feet stay on the ground.
 */
QuadJoints shaped(const QuadJoints& q, const QuadShape& k);

}  // namespace fx::animals
