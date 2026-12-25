// Glasses and goggles (src/parts/glasses.ts), and what hangs something in front of the eyes for other files.
//
// `glasses::Fit` shares its name with that of the tops and is in `glasses`; the rest is in `parts` itself, and can be said either way.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

/** Outline of a lens: distance from its centre (in half-widths) by angle; 0° = temple side, 90° = up. */
using Shape = Fn<double(double phi)>;

struct Superellipse {
  double w, h, n;
  double operator()(double phi) const { return pow(pow(abs(cos(phi)) / w, n) + pow(abs(sin(phi)) / h, n), -1 / n); }
};
inline Superellipse superellipse(double w, double h, double n) { return {w, h, n}; }

inline double ROUND(double) { return 0.9; }
/** Rounded rectangle, a touch taller at the temple side. */
inline double SQUARE(double phi) { return superellipse(1, 0.7, 4.5)(phi) * (1 + 0.04 * cos(phi - 50 * DEG)); }
/** Trapezoid with a raised outer corner. */
inline double WAYFARER(double phi) { return superellipse(1.02, 0.8, 3.6)(phi) * (1 + 0.1 * cos(phi - 38 * DEG) - 0.05 * cos(phi + 120 * DEG)); }
/** Teardrop, sagging towards the cheek. */
inline double AVIATOR(double phi) { return superellipse(1.04, 0.86, 2.5)(phi) * (1 + 0.2 * pow(max(0, cos(phi + 68 * DEG)), 2)); }

namespace glasses {

inline constexpr Vec3 Y{0, 1, 0};

/** Everything needed to hang something in front of the eyes, measured from the face. */
struct Fit {
  double hs = 0;
  /** Half-width of a normal lens (m). */
  double W = 0;
  /** Top of the ear, where a temple arm rests (left side; mirror x). */
  Vec3 ear;
  /** Point in a lens's own plane: u towards the temple, v up, d forward (m). */
  Vec3 P(double sgn, double u, double v, double d = 0) const;
  /** Lens-plane basis for lathes: +Y is forward. Radii come out along u/v. */
  Mat4 M(double sgn, double u = 0, double v = 0, double d = 0) const;
  /** Forward normal of a lens. */
  Vec3 N(double sgn) const { return (sgn > 0 ? left : right).n; }

  /** The middle of the left lens, and the three ways of either lens's plane: to the temple, up and forward. */
  Vec3 at;
  struct Basis { Vec3 r, u, n; } left, right;
};

}  // namespace glasses

/** Head-tube angle (left side) at which the surface at t sits at sideways distance x. */
double thetaAtX(const Ctx& c, double t, double x);

/** Head t of the top of the ear: straps and cords pass above it. */
double earTopT(const Ctx& c);

/** z of the face's centre line at height y: the head's own surface plus the nose. */
double midZ(Ctx& c, double y, double x = 0);

/** How far the lenses wrap round the face and lean (degrees), and how much further out they are (m); `seat`: lying on the face, as goggles do. */
struct FitOpts { double wrap = 6, tilt = 7, out = 0; bool seat = false; };
glasses::Fit fit(Ctx& c, const FitOpts& o = {});

/** Keep a point at least `clear` outside the head's own surface. */
Vec3 clearHead(Ctx& c, Vec3 p, double clear);

/** Shape angle seen by a lathe at angle a (lathes turn the other way on the right lens). */
inline double phiOf(double sgn, double a) { return -sgn * a; }

/** A lens: a thin, slightly domed disc cut to the shape. */
void lens(Ctx& c, const glasses::Fit& f, double sgn, const Shape& shape, const Str& channel = "lens", double scale = 1, double d = 0);
List<Vec3> rimPath(const glasses::Fit& f, double sgn, const Shape& shape, double grow, int n = 32, double d = 0);
/** Point on the rim's centre line at shape angle phi (degrees). */
Vec3 rimAt(const glasses::Fit& f, double sgn, const Shape& shape, double grow, double deg, double d = 0);

struct TempleOpts {
  /** Cross-section [height, thickness] at the hinge and at the ear (m). */
  V2 r0{}, r1{};
  /** Thicker tip sleeve from this fraction on (wire frames). */
  Opt<double> tip = {};
  Str channel = "main";
  Str tipChannel = "tips";
};
/** A temple arm from a hinge point back over the ear, hooked down behind it. */
void temple(Ctx& c, const glasses::Fit& f, double sgn, const Vec3& hinge, const TempleOpts& o);

/** Nose pads on wire arms: they rest on the flanks of the nose, just below the bridge. */
void pads(Ctx& c, const glasses::Fit& f, const Shape& shape, double grow, const Str& channel = "pads");

struct WireFrame { double wire = 0.00075, hingeAt = 22; bool doubleBridge = false; double lensScale = 1; };
/** Thin metal frame: wire rims, bridge(s), pads, wire temples with sleeves. */
glasses::Fit wireFrame(Ctx& c, const Shape& shape, const WireFrame& o = {});
struct AcetateFrame { double depth = 0.0016, width = 0.0018; };
/** Thick acetate frame: moulded front, keyhole bridge, wide temples, pinned hinges. */
glasses::Fit acetateFrame(Ctx& c, const Shape& shape, const AcetateFrame& o = {});

inline ChannelDef METAL(const Str& color) { return {.label = "Frame", .color = color, .kind = "metal"}; }
inline const ChannelDef CLEAR{.label = "Lenses", .color = "#cfe3ea", .kind = "glass", .opacity = 0.16};
inline const ChannelDef TIPS{.label = "Temple tips", .color = "#1c1c1f", .kind = "plastic"};
inline const ChannelDef PADS{.label = "Nose pads", .color = "#d9d5cc", .kind = "rubber"};
inline const ChannelDef HINGE{.label = "Hinges", .color = "#b9bcc2", .kind = "metal"};

namespace glasses {
using parts::FRONT, parts::Shape, parts::Superellipse, parts::superellipse, parts::ROUND, parts::SQUARE, parts::WAYFARER, parts::AVIATOR, parts::thetaAtX, parts::earTopT, parts::midZ, parts::FitOpts, parts::fit;
using parts::clearHead, parts::phiOf, parts::lens, parts::rimPath, parts::rimAt, parts::TempleOpts, parts::temple, parts::pads, parts::WireFrame, parts::wireFrame, parts::AcetateFrame, parts::acetateFrame;
using parts::METAL, parts::CLEAR, parts::TIPS, parts::PADS, parts::HINGE;
}  // namespace glasses

}  // namespace fx::parts
