// What hold.cpp and handling.cpp share: a finger of a solved hand, and what has once been worked out for the hands of a body.
// (hold.ts and handling.ts each write these out where they need them.)
#pragma once
#include <list>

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

/** All that a body's hands are made of, as numbers: where the joints of both are, the fingers, the size. */
using HandNumbers = std::array<double, 2 * 16 * 3 + 5 * 10 + 2>;
HandNumbers handNumbers(const Rig& rig);

/**
 * What has been worked out for the hands of a body, kept by each thread: a hand on its way to a thing asks for the same
 * again every frame. It goes by the numbers of the hands and not by the rig, which may be another body's by then, and
 * is there for the bodies that were asked for last.
 */
template <class Known> Known& knownOf(const Rig& rig) {
  constexpr size_t BODIES = 64;
  thread_local std::list<std::pair<HandNumbers, Known>> bodies;
  const HandNumbers hands = handNumbers(rig);
  const auto had = std::find_if(bodies.begin(), bodies.end(), [&](const auto& b) { return b.first == hands; });
  if (had != bodies.end()) bodies.splice(bodies.begin(), bodies, had);
  else {
    bodies.emplace_front(hands, Known());
    if (bodies.size() > BODIES) bodies.pop_back();
  }
  return bodies.front().second;
}

}  // namespace fx
