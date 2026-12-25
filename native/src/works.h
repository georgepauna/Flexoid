#pragma once
#include "anim/gait.h"

namespace fx {

struct Object3D;

/**
 * What the parts of a thing do while a clip plays, and where a thing is that has left the hand and is on its way back
 * to one. `Flexoid::propAt` does both for the things of a clip; the guns' own way with their parts is `workGun`.
 */

/** How far of its way a part is at `t`: straight from key to key. */
double keyed(const List<V2>& keys, double t);

/**
 * The parts of a thing as a clip has them `t` seconds in (`ClipInfo.works`): so far of their way, in a hand (`grips`, by
 * the hand as the clip is played), or nowhere. What the clip says nothing of is left as it is.
 */
void workParts(Object3D* thing, const List<anim::GunWork>& works, double t, const anim::PerHand<Object3D*>& grips, Hand other);

/** One way of a thing through the air on one body: where the hand lets go of it and where a hand has it again, in the character's space, and which way it is turned there. */
struct TossWay {
  double from = 0;
  double to = 0;
  Hand into = Hand::R;
  bool bounce = false;
  double spin = 0;
  /** Three numbers of the place, four of the turn. */
  std::array<double, 7> a{}, b{};
};

/** Which way a tossed thing is on, and how far, 0..1; or (no way) the hand that has it. */
struct Tossed { const TossWay* way = nullptr; double u = 0; Hand hand = Hand::R; };
/** The same `t` seconds into its clip (one of `T` seconds that goes round, if `loop`), for what is in `hand` as the clip begins. */
Tossed tossAt(Hand hand, const List<TossWay>& ways, double t, double T, bool loop);

/** Where a thing on its way is: its place and turn, in the character's space. `middle` is the middle of it in its own frame, which is what flies and what bounces, `r` above the floor. */
void tossed(const TossWay& w, double u, const V3& middle, double r, Vec3& at, Quat& turn);

}  // namespace fx
