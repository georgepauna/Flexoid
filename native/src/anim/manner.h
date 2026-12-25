#pragma once
#include <atomic>
#include "../base.h"

namespace fx::anim {

/**
 * What of a body shows in the way it goes, each 0..1: the bent back of age, a heavy trunk, a child's light one.
 * `bakeClip` reads it off the body's sliders and gives it to the pose (`Pose.manner`); the gaits that are `paced` use it.
 */
struct Manner {
  double old = 0, heavy = 0, young = 0;
  bool operator==(const Manner&) const = default;
};
inline constexpr Manner NO_MANNER{};
/** Of any body: its `stoop`, `waist`, `belly`, `headSize` and `height`. */
Manner mannerOf(double stoop, double waist, double belly, double headSize, double height);
template <class Body> Manner mannerOf(const Body& b) { return mannerOf(b.stoop, b.waist, b.belly, b.headSize, b.height); }
/** How much of a gait's stride and speed such a body makes: the old step short, the heavy a little shorter than most. */
inline double paceOf(const Manner& m) { return 1 - 0.24 * m.old - 0.1 * m.heavy; }

/** Something made for a pace: `paced(make)(pace)` is `make(pace)`, kept for the next frame that asks at the same one (on this thread, the last pace asked for). */
template <class Make> auto paced(Make make) {
  using T = std::decay_t<decltype(make(1.0))>;
  // (what is kept is each thread's own: the same clip may be baked on several at once)
  struct Kept { double pace; std::shared_ptr<const T> made; };
  static std::atomic<int> made{0};
  const int id = ++made;
  return [make, id](double pace) -> const T& {
    static thread_local PerThread<std::unordered_map<int, std::vector<Kept>>> kept;
    std::vector<Kept>& mine = kept()[id];
    for (const Kept& k : mine) if (k.pace == pace) return *k.made;
    mine.push_back({pace, std::make_shared<const T>(make(pace))});
    return *mine.back().made;
  };
}

}  // namespace fx::anim
