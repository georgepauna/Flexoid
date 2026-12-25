// The scenes: what a figure does in a world (native/test/world.ts says what a scene is). The scenes themselves are in files of
// their own beside this one, world_<name>.cpp and native/test/world_<name>.ts, line for line the same.
#pragma once
#include "../Flexoid.h"
#include "../world/contact.h"
#include "areas.h"

namespace fx::test {

inline constexpr double DT = 1.0 / 60;
/** The bodies a scene is played with: the usual one, a child and a big one. */
inline const Str BODIES[] = {"usual", "child", "big"};
FlexoidConfig bodyOf(const Str& body);
/** A figure for a scene: bare, but for what `dress` puts on it. */
std::unique_ptr<Flexoid> figure(const Str& body, const Fn<void(FlexoidConfig&)>& dress = {});

/** What a scene comes to. */
class Tale {
  Pieces all;
  int steps = 0;
 public:
  /** One number, or those of a place or a turn; nothing at all is 1e9. */
  struct Said {
    Doubles n;
    template <class T> requires std::is_arithmetic_v<T> Said(T x) : n{static_cast<double>(x)} {}
    Said(const Vec3& v) : n{v.x, v.y, v.z} {}
    Said(const Quat& q) : n{q.x, q.y, q.z, q.w} {}
    Said(const Mat4& m) : n(m.elements.begin(), m.elements.end()) {}
    template <size_t N> Said(const std::array<double, N>& a) : n(a.begin(), a.end()) {}
    template <class T> Said(const Opt<T>& o) : n(o ? Said(*o).n : Doubles{1e9}) {}
  };
  List<std::pair<Str, Str>> of;
  /** Something that came of it: a word, and whatever numbers go with it. */
  void say(const Str& word, std::initializer_list<Said> said = {});
  /** What touches what. */
  void touches(const List<world::Contact>& all);
  /** Where a thing is in what it hangs on. */
  void thing(const Str& name, const Object3D& o) { say(name, {o.position, o.quaternion, o.visible}); }
  /** A step is over. Every tenth, where all the bones of these are is held, and what was said. */
  void step(std::initializer_list<const Flexoid*> who = {}) { if (++steps % 10 == 0) hold(who); }
  /** The same now, whichever step it is. */
  void hold(std::initializer_list<const Flexoid*> who = {});
};

struct Scene { Str name; Fn<void(Tale&)> play; };

/** A function for each file of scenes, and a line in area_world.cpp. */
List<Scene> world_worldA();
List<Scene> world_worldB();

}  // namespace fx::test
