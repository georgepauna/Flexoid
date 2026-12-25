// What hold.cpp and handling.cpp share: a finger of a solved hand, and what has once been worked out for the hands of a body.
// (hold.ts and handling.ts each write these out where they need them.)
#pragma once
#include <memory>
#include <unordered_map>

#include "anim/pose.h"
#include "core/rig.h"
#include "hold.h"

namespace fx {

/** `+x.toFixed(digits)`: the number that is written with so many digits after the point. */
double toFixed(double x, int digits);
/** The same to find a thing kept under that text again: "-0.000" is another text than "0.000". What is asked for first decides for all that are written alike. */
inline double keyFixed(double x, int digits) { const double k = toFixed(x, digits); return x < 0 && k == 0 ? -1e-9 : k; }

/** The finger rotations of a solved hand, to five digits. */
FingerTurns fingerTurns(Hand hand, const anim::Frame& frame);

/** A finger as it is bent in a solved hand, from the hand's own bone and in its axes (reference metres). */
struct BentFinger {
  /** Its joints, the knuckle first. */
  std::array<Vec3, 3> joints;
  /** How the last of the bones asked for is turned. */
  Quat turn;
  /** From the joint before the last to the last, at rest: a finger's last bone is about as long as the one before it. */
  Vec3 step;
};
/** `bones`: how many of the finger's three, from the knuckle on. */
BentFinger bentFinger(const Rig& rig, Hand hand, Finger finger, const anim::Frame& frame, int bones = 3);

/**
 * What has been worked out for the hands of a rig, kept by each thread for as long as the rig is there: a hand on its
 * way to a thing asks for the same again every frame. It goes by the rig and not by its measures: what is asked for
 * first decides for all that are written alike (`keyFixed`), and a figure's fist would go by what others of its size
 * have had in theirs.
 */
template <class Known> Known& knownOf(const Rig& rig) {
  struct Entry { std::weak_ptr<const int> of; Known known; };
  static thread_local PerThread<std::unordered_map<const int*, Entry>> mine;
  std::unordered_map<const int*, Entry>& all = mine();
  /** At how many of them those whose rig is gone are next thrown out. */
  thread_local size_t full = 64;
  const auto had = all.find(rig.own.get());
  if (had != all.end() && !had->second.of.expired()) return had->second.known;
  if (all.size() >= full) std::erase_if(all, [](const auto& e) { return e.second.of.expired(); }), full = 2 * all.size() + 64;
  return (all[rig.own.get()] = Entry{rig.own, Known()}).known;
}

}  // namespace fx
