#pragma once
#include "kit.h"

/**
 * What the old reptiles of the air and of the sea have in common, and what is drawn alike on both: a bill of horn in two
 * halves (`bill`), a thin upright blade between two lines (`blade`: a crest, a vane on a tail, a keel), things carried in
 * the body until a clip shows them (`show`), a bone turned about any line (`spin`), and the buckles, seams and laces of
 * what they wear.
 */
namespace fx::animals::oldreptiles {

inline constexpr double D = PI / 180;
inline const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
inline Vec3 V(double x, double y, double z) { return Vec3(x, y, z); }
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
using At = Fn<V3(double x, double y, double z)>;

// ---- poses ---------------------------------------------------------------------------------------------------------------------------------------
/** A bone turned further, about any line of its own space at rest. */
void spin(APose& p, std::string_view bone, const Vec3& axis, double deg);
void give(APose& p, std::string_view bone, const Quat& q, double k = 1);
/** The same turn on the other side of the body. */
inline Quat mirrored(const Quat& q) { return Quat(q.x, -q.y, -q.z, q.w); }

// ---- a thing that is not always there --------------------------------------------------------------------------------------------------------------
/** How small a thing is as it is kept in the body: `show` makes it as big as it is. */
inline constexpr double SMALL = 0.02;
/** Places of a thing kept at a bone's joint, in units, as they are once it is shown. */
Fn<Vec3(double x, double y, double z)> kept(const Kit& k, std::string_view bone);
void show(APose& p, std::string_view bone, double k);
struct FishOptions { V3 at{}; V3 turn{}; };
/** A fish for them, its head to +Z, `long_` units: on a bone it is kept at. Channels `fish`, `fishFin`, `fishEye`. */
void fish(Kit& k, std::string_view bone, double long_, const FishOptions& o = {});

// ---- a bill ------------------------------------------------------------------------------------------------------------------------------------------
/** A bill at a place of its length: the height of the lips there, half its width, how high it is over them and how deep under them. */
struct Lip { double z = 0, y = 0, w = 0, up = 0, dn = 0; };
inline Lip L(double z, double y, double w, double up, double dn) { return {z, y, w, up, dn}; }
/** The bill between its places, drawn smooth. */
Lip lipAt(const List<Lip>& rows, double z);
struct BillOptions {
  /** How sharp its back is and how sharp it is below: 1.2 a roof, 2.4 round. */
  double ridge = 1.5;
  double keel = 1.9;
  /** Where the lower half begins; with the upper one if nothing is said. */
  Opt<double> from;
  double n = 26;
  double in = 0.22;
};
/**
 * A bill: two solid halves that shut on each other, the upper on Head and the lower on Jaw, by its places in the head's
 * own frame `H`. Tags for the paint: `bill` and `billLow` outside, `palate` inside.
 */
void bill(Kit& k, const At& H, const List<Lip>& rows, const BillOptions& o = {});
struct PegOptions { double out = 0.15; double lean = 0; double thick = 0.2; Str channel = "tooth"; int cols = 6; };
/** Teeth along the lips of a bill, both sides: from `a` to `b`, `n` of them, each `size(f)` long, up from the jaw or down from the head; `out` leans them to the side, `lean` ahead. */
void pegs(Kit& k, const At& H, const List<Lip>& rows, std::string_view bone, double a, double b, int n, const Fn<double(double f)>& size, const PegOptions& o = {});

// ---- a blade ------------------------------------------------------------------------------------------------------------------------------------------
struct BladeOptions { double n = 30; double rows = 9; Vec3 side{1, 0, 0}; };
/**
 * A thin upright blade from a line it stands on to the line of its edge, both of them given from its front to its back:
 * a crest of horn, a vane on a tail, a keel. `thick(f, v)` is half as thick as it is at a place (`f` along it, `v` up to
 * its edge); one number thins out to the edge and to both ends. Its last quarter is tagged `<on>Rim`.
 */
void blade(Kit& k, const Str& on, const List<Vec3>& foot, const List<Vec3>& edge, const Of<double(double f, double v)>& thick, const SkinBy<const Vec3&, double, double>& skin, const BladeOptions& o = {});

// ---- for what they wear ----------------------------------------------------------------------------------------------------------------------------------
/** A frame that stands on a place: `up` out of it, `ahead` as near as that lets it. */
Mat4 stand(const Vec3& at, const Vec3& up, const Vec3& ahead, double s = 1);
struct RoundOptions { double cols = 20; Fn<void(Vec3& p)> warp; };
/** A solid turned on a lathe, by its outline [radius, height] from the bottom up its outside, on a frame. `warp` bends it in the frame's own measures. (Whoever uses this namespace says `fx::round` for the nearest whole number.) */
void round(Kit& k, std::string_view ch, const Mat4& m, const List<V2>& prof, const SkinAt& skin, const RoundOptions& o = {});
struct WireOptions {
  /** How many pieces it is drawn in; 0: four for each point, eight at the least. */
  int n = 0;
  double cols = 8;
  bool closed = false;
  Vec3 up{0, 1, 0};
};
/** A cord through points of a frame, or through points as they are (no frame). */
void wire(Kit& k, std::string_view ch, const Opt<Mat4>& m, const List<V3>& pts, const Of<Girth(double f)>& r, const SkinAt& skin, const WireOptions& o = {});
/** A buckle on a strap: a frame of metal with its pin, `w` half as wide as the strap, lying on a place with the strap running `along`. */
void buckle(Kit& k, std::string_view ch, const Vec3& at, const Vec3& n, const Vec3& along, double w, const Skin& skin);
/** Stitches along a line, `gap` apart, each a short thread lying on it. */
void stitch(Kit& k, std::string_view ch, const List<Vec3>& line, double r, double gap, const SkinAt& skin);
struct SlabOptions { double dome = 0; Str hem; Opt<double> r; };
/** A flat plate of cloth, leather or wood by its outline in a frame (x to the side, z ahead), `t` thick, its middle raised by `dome`. */
void slab(Kit& k, std::string_view ch, const Mat4& m, const List<V2>& outline, double t, const SkinAt& skin, const SlabOptions& o = {});
/** The outline of an oval, or of a rounded square (`e` over 2). */
List<V2> oval(double a, double b, double e = 2, int n = 24);

}  // namespace fx::animals::oldreptiles
