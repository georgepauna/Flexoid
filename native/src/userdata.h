#pragma once
#include "carry.h"
#include "handling.h"
#include "hold.h"
#include "props/base.h"

namespace fx {

class Cord;  // cord.h

/** How far a thing that is drawn by the other hand (`PropDef.draws`) is set to follow it. */
struct Strung {
  bool on = false;
  double reach = 0;
  V3 nock{};
  List<Str> with;
};

/** What an object of the scene says of itself, where it says something: three.js's `userData`, for the things this library puts there. */
struct UserData {
  // a grip point: the fingers of the hand closed on a handle, and with a small thing between two of them
  Opt<FingerTurns> closed;
  Opt<PinchedHand> pinched;
  /** a carry point */
  Opt<CarryInfo> carry;

  // a thing for the hands
  std::shared_ptr<const Handling> handling;
  /** What the fist closes on. */
  Opt<FistGirth> girth;
  /** Which prop of the library's it is; empty for a thing of somebody else's. */
  Str prop;
  bool pinch = false;
  bool mirrored = false;
  bool packed = false;
  bool stowed = false;
  /** Its parts that bend it (`PropMove.shift`). */
  List<Str> bends;
  Opt<Strung> strung;
  /** A part that moves: its way, as it is on this one. */
  Opt<props::PropMove> moves;
  /** Its cords, which live as long as it does: `hangCords` puts them here, `cordsOf` finds them. */
  List<std::shared_ptr<Cord>> cords;

  // a mesh
  Str channel;
  /** No ink lines round it: 'all' for none at all, 'clear' for what they would cover. */
  Str noInk;
  Opt<double> ink, inkValleys;
  bool inkQuiet = false;
  bool ownShade = false;
  bool bareSkin = false;
};

/** What an object says of itself, to be written to: made where it has said nothing. */
UserData& said(Object3D* object);
/** The same to be read: what an object says that has said nothing is the defaults. */
const UserData& saidBy(const Object3D* object);

}  // namespace fx
