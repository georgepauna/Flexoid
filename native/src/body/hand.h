#pragma once
#include "../core/builder.h"
#include "../core/rig.h"

namespace fx::parts { struct Ctx; }
namespace fx::body {

/**
 * The bare hand: one skin from the wrist to the fingertips, modelled the way a hand is modelled by hand. A coarse cage
 * (a ring of twenty round the palm that parts into four fingers of eight at the webs, a thumb let out of its side
 * over the ball of the thumb, three loops at every joint) is smoothed once into the surface. The wrist end is the
 * palm tube of the rig, so the forearm meets it as it always did; a glove draws its own hand over that tube.
 *
 * A coarse build (`HAND_FINE`) has the same fingers as grids of their own, on the palm tube: the game build thins a
 * figure by taking rows and columns out, and a cage has none to take.
 */
inline constexpr double HAND_FINE = 0.85;

/**
 * The form of a finger: its axes, and its cross-section `s` metres from the knuckle as half its width, how far its
 * back stands above the line of its bones and how far its pad hangs below. The back of a finger is up; a thumb's is
 * turned half way to the side, its pad to the palm.
 */
struct FingerForm {
  Finger name{};
  Vec3 base, dir, up, side;
  double r = 0;
  V3 len{};
  double total = 0;
  V3 at(double s) const;
  /** The point on its skin `s` along and at the angle `a` round it (0 the back, pi the pad, a quarter turn its side towards the thumb), `lift` metres off. */
  Vec3 on(double s, double a, double lift = 0) const;

  /** What `at` and `on` go by. [where, half width, back, pad], the last three in finger radii; and the power that makes the round of it squarer than round. */
  List<V4> K;
  double pw = 1;
};
FingerForm fingerForm(const Rig& rig, Finger name, double sgn, bool fit = false, const Fn<V2(double)>& under = {}, double square = 2.5);

/**
 * A cage of polygons, rounded into a surface by one step of Catmull and Clark's subdivision, points and their weights
 * alike. The step draws every point in towards its neighbours, which takes the knuckles off a hand: `keep` gives that
 * much of it back, to the point and to the new points round it, so the surface runs through the cage and not inside it.
 */
struct Cage {
  List<Vec3> p;
  List<Skin> w;
  List<List<int>> f;
  int add(const Vec3& p, const Skin& w);
  void face(List<int> v) { f.push_back(std::move(v)); }
  /** Every face wound the same way round, and that way outwards. */
  Cage& orient();
  Cage smooth(double keep = 0) const;
  /** Into a mesh, with smooth normals; `mirror` for the other side of the body. */
  void emit(Sink& sink, bool mirror) const;
};
/** How much of the cage's own form the smoothing leaves. */
inline constexpr double KEEP = 0.85;

/**
 * A finger as a grid of its own, from inside the palm to a round end: `cols` round it (four, eight, twelve), `skin` by
 * how far along. Thinned by what each line costs alone, a finger loses its tip first and then its sides, and is a
 * thorn. So the ring before its tip stays (`Sink.frame`: it is the end of the whole finger), and its four corners,
 * which its columns start at, stay in a build that shows a thing `reads` metres across (`Sink.forms`: they are its
 * width): what is left of it there is a box with a blunt end, as wide as the finger nearly.
 */
void fingerGrid(Sink& sink, const FingerForm& f, int cols, const Fn<Skin(double)>& skin, double reads = 0);

/**
 * The bare hand of one side, and its nails in a channel of their own (none with no `nails`). `fit` is for a hand
 * with a glove on that leaves the fingers bare: no pads, cords or knuckles that would come through it.
 */
void bareHand(parts::Ctx& c, const Str& channel, const Opt<Str>& nails, Side side, bool fit = false);

/**
 * A fingernail: a plate on the back of the last bone, standing a hair off the skin, with a round cuticle and its
 * edges turned down, that runs out past the fingertip by `grown` (0 cut short, 1 some two finger widths) and ends round.
 * `reads`: how long a coarse build's reads (`Sink.small`): a build that shows nothing that small leaves it out whole.
 */
void fingerNail(parts::Ctx& c, const Str& channel, const FingerForm& F, Bone bone, double grown, double reads = 0);

}  // namespace fx::body
