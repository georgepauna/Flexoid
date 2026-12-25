#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/math.h"

namespace fx::world {

class Cast;
class Performer;

/**
 * Where a camera stands to film flexoids that act: worked out from where their heads and shoulders are at that
 * moment, so that a shot holds whoever is in it, tall or small, standing or seated, leaning or upright. A head is
 * taken as its body carries it and its look has turned it (`Performer.head`, `facing`), not as it is in that frame:
 * one who shakes the head, nods or talks moves inside the picture, and the picture stays where it is.
 *
 *     Framing shot;
 *     closeUp(ann, {}, shot);                          // each frame: ann's face, from a little to one side
 *     camera.position = shot.from; camera.lookAt(shot.at); camera.fov = shot.fov;
 *     overShoulder(ben, ann);                          // past ben's shoulder at ann, whatever their heights
 *     twoShot(ann, ben);                               // both, from the side
 *     clearView(cast, shot);                           // and out of anybody's body and anything solid
 *
 * These are places to start from, not a director: which shot, when to cut and how the camera moves between is the
 * game's. Each takes a framing to fill, for whoever calls it every frame: filled again, a framing is the same shot as
 * it was (it keeps the side it was on, the way the camera stood and where it was aimed: `side`, `yaw`, `held`), so
 * begin a new shot with those left out.
 */
struct Framing {
  Vec3 from, at;
  /** Degrees, top to bottom. */
  double fov = 30;
  /** The shoulder an over-the-shoulder shot is over: filled again frame after frame, the shot stays on its side. */
  Opt<Side> side = {};
  /**
   * The way the camera of a `closeUp` or a `twoShot` was set by when it was last filled, radians round the upright:
   * the way the face was turned, the way from the one to the other. Filled again frame after frame, the camera stays
   * where that put it while they only turn a little (a glance aside, two who sway where they stand), and comes round
   * after one who has turned for good no further than it must.
   */
  Opt<double> yaw = {};
  /**
   * Where the heads (and the shoulder) the shot is set by were when it was last filled. Filled again frame after
   * frame, each is followed only once it has gone further from there than a body sways where it stands, and then
   * that far behind: the picture is still under one who talks, nods and shifts their weight, and goes with one who
   * walks off, sits down or gets up.
   */
  List<Vec3> held = {};
};
/** How much of someone a shot holds: the face, head and shoulders, down to the waist, or all of them. */
enum class ShotSize : uint8_t { face, bust, waist, full };

struct CloseUp {
  ShotSize size = ShotSize::bust;
  /** Degrees round from straight in front of the face, + to the subject's own left. */
  double side = 25;
  /** Degrees the camera looks down from (0: at the height of the eyes). */
  double up = 0;
  double fov = 24;
};
/**
 * One alone. `side`: degrees round from straight in front of the face, + to the subject's own left (default 25).
 * `up`: degrees the camera looks down from (default 0: at the height of the eyes). `fov` default 24: the distance
 * follows from it and the size. The front is the face's own (`facing`), so one who has turned to look at somebody is
 * still seen from the front of the face; filled again, the camera stays where it stood while the face only glances
 * aside (`yaw`).
 */
Framing& closeUp(Performer& who, const CloseUp& opts, Framing& out);
inline Framing closeUp(Performer& who, const CloseUp& opts = {}) { Framing out; return closeUp(who, opts, out); }

struct OverShoulder {
  Opt<Side> side = {};
  ShotSize size = ShotSize::bust;
  double back = 0.55;
};
/**
 * Past one's shoulder at another. Seen from above, the camera stands on the line from the other's face through that
 * shoulder, behind it, and a little over the shoulder's top: so the face is never hidden by the shoulder it is seen
 * over, and the camera looks down on one who sits and up at one who stands, without going down behind a back to do it.
 * `side`: which shoulder (default: the one that has the head in front least between it and the face; a framing that
 * is filled again keeps the side it had, so the shot does not change sides as the two move). `back`: metres behind
 * the shoulder (default 0.55 of a 1.75 m body). `size` is how much of the other the picture holds (default `bust`),
 * with room beside it for the shoulder.
 */
Framing& overShoulder(Performer& of, Performer& on, const OverShoulder& opts, Framing& out);
inline Framing overShoulder(Performer& of, Performer& on, const OverShoulder& opts = {}) { Framing out; return overShoulder(of, on, opts, out); }

struct TwoShot {
  /** 1 or -1. */
  int side = 1;
  double fov = 30, aspect = 16.0 / 9;
  /** Metres about the heads, for two of 1.75 m. */
  double room = 0.45;
};
/**
 * Two together, from the side of the line between them. `side` 1 or -1 picks which side (1: the first is on the
 * left of the picture). The camera stands far enough back for both heads with room about them, whatever the
 * difference in their heights; `aspect` is the picture's width over its height (default 16 / 9). Filled again, it
 * stays square to the line as that was, while the two only sway or shift where they stand (`yaw`).
 */
Framing& twoShot(Performer& a, Performer& b, const TwoShot& opts, Framing& out);
inline Framing twoShot(Performer& a, Performer& b, const TwoShot& opts = {}) { Framing out; return twoShot(a, b, opts, out); }

/**
 * A camera kept out of bodies and of what is solid: moved out of every performer's room it stands in (with `room`
 * metres to spare, default 0.2) and out of every solid that is as high as it stands. What it looks at is left alone.
 */
Framing& clearView(Cast& cast, Framing& shot, double room = 0.2);

}  // namespace fx::world
