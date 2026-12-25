#pragma once
#include "../three/math.h"

namespace fx {

/**
 * The bust: two rounded forms on the front of the rib cage. They are part of the torso's own surface, so clothes are
 * drawn over them like over any other part of the body. What is stretched from one to the other is held off the
 * hollow between them, the stiffer the further: `span` says how far, for whatever is being drawn.
 */
struct Bust {
  /** How far the forms stand off the chest wall at their fullest. */
  double depth = 0;
  /** Where each is fullest, and the fold under it: x from the middle, y in the torso's own heights. */
  double apexX = 0;
  double apexY = 0;
  double foldY = 0;
  /**
   * How what is drawn now lies over the two forms: 0 as the skin does, into the hollow between them and the fold under
   * them, 1 a stiff sheet held up from one to the other (a breastplate). It is set for each part as it is built.
   */
  double span = 1;
  /** Set when a point on the forms is asked for at the span set: what is drawn there depends on whatever set it, and nothing else does. */
  bool asked = false;
  /** How far the surface stands off the chest wall at a point of the front, for a span (the one set, unless given). */
  double height(double x, double y, Opt<double> span = {});
  /** Move a point out to the surface: `at` is where on the chest wall it stands, if it has been moved off it since. */
  void lift(Vec3& p, Opt<double> span, const Vec3& at);
  void lift(Vec3& p, Opt<double> span = {}) { lift(p, span, p); }

  /** What `makeBust` has worked out of the slider for the two forms. */
  double size = 0, wide = 0, up = 0, down = 0, inSkin = 0, inCloth = 0;

 private:
  double form(double x, double y, bool bare) const;
  Vec3 dir(double x) const;
};

/** `size` is the bust slider (0..1.5), `half` half the width of the rib cage where it is widest. The torso's relief and the rig have the same one: what sets `span` changes both. */
std::shared_ptr<Bust> makeBust(double size, double hipY, double half);

}  // namespace fx
