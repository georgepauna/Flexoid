#pragma once
#include "../core/builder.h"
#include "../core/rig.h"
#include "hip.h"

namespace fx::parts {
struct Ctx;
}

namespace fx::body {
using parts::Ctx;

/**
 * Where the leg runs into the foot, and the row the legs part from, for tuning (metres; the hollows of the hips
 * themselves are `HOLLOW`, which what is worn there shares). `ankle` is how wide the hollow is that shin and foot
 * meet in: the tendon behind and the instep in front. `loop` is how far over the crotch the row runs that the legs
 * part from, where no fold holds it: behind and at the side, and `low` in front, where it has to come down to the
 * crotch and the nearer the better.
 */
inline constexpr struct { double ankle = 0.02, loop = 0.04, low = 0.016; } JOIN;

struct LowerOpts {
  using At = Fn<void(Vec3& p)>;
  /** Columns round a leg; the trunk has twice as many. */
  int n = 0;
  /** The trunk as it is drawn: rows per unit t, what is laid over a point of its tube, and its weights above the hips. */
  Fn<double(double t)> rows;
  Fn<void(Vec3& p, double theta, double t)> warp;
  Fn<void(Skin& s, const Vec3& p)> skin;
  /** What is laid over any point of the hips: the trunk's own drawing where it needs no place on the tube. */
  At soft;
  const HipSkin& hip;
  /** What is laid over a point of the left leg, and of the left foot: the right side is their mirror image. */
  At leg;
  At foot;
  /** Where a bare foot stops for its toes, which are a skin of their own that it is sewn to (t on the foot): none, and it runs to its end. */
  Opt<double> toes;
};

/** A leg's first stretch on show: where it ends (t on the leg), and whether a whole bare foot follows. */
struct Shown {
  double to = 0;
  bool foot = false;
};

/** The ring a grid ends in, point by point, and its first point a second time, where the grid closes on itself. */
struct End {
  List<int> ring;
  int again = 0;
};

/**
 * The skin from the trunk down: one surface, not tubes pushed into each other. The body is taken as one solid, the
 * tubes run together with a hollow where two meet (`HOLLOW`, `JOIN`), and rows are laid round it: level rings round the trunk
 * that part at the crotch into a ring round each thigh, on down the leg, round the heel in a fan, and along the
 * foot to the toes. Drawn as one grid, so a build that thins rows and columns has no seam to open: its columns are
 * the trunk's, the left half from the middle of the front round the side to the middle of the back and the right
 * half back again, and each half closes on itself down the inside of its leg.
 * It looks at the rig and keeps the options.
 */
class Lower {
 public:
  Lower(const Ctx& c, LowerOpts o);
  int n;
  /** The ring a foot that stops for its toes ends in (the left's, the right's), and its first point a second time, where the grid closes. */
  struct {
    Opt<End> L, R;
    Opt<End>& operator[](Hand h) { return h == Hand::L ? L : R; }
  } ends;
  /** Where on a leg the hips end (t on the leg): the trunk's grid has the legs at least this far down. */
  double below;
  /**
   * The trunk from `top` (t on the torso) down, and both legs as far as both are on show: to their feet, where both
   * have one. Says how far down the legs it went (t on the leg, 1 with the feet).
   */
  double trunk(Sink& sink, double top, const Shown& l, const Shown& r);
  /** One leg by itself, from `from` (t on the leg) down: `sgn` 1 for the left, -1 for the right. */
  void leg(Sink& sink, double sgn, double from, double to, bool withFoot);

 private:
  struct Work;
  std::shared_ptr<Work> w;
};
inline Lower lower(const Ctx& c, LowerOpts o) { return Lower(c, std::move(o)); }

}  // namespace fx::body
