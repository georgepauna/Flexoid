#pragma once
#include "clips/quadruped.h"
#include "kit.h"
#include "wear.h"

/** What the dinosaurs all can wear, registered. Each species calls it before it registers itself; the second time it does nothing. */
namespace fx { void bring_animals_dinosaurs(); }

/**
 * What the dinosaurs on two legs and on four have in common: a hide of scales with patterns laid over it scale by scale,
 * skulls drawn from their outline, feet, rows of horn along a back, necks and trunks put where a clip wants them, an egg
 * to hatch out of, and tack that goes round a tail as well as a chest.
 */
namespace fx::animals::dinosaurs {

inline constexpr double D = PI / 180;
inline const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
inline double fr(double v) { return v - floor(v); }
/** A saw with even teeth: 1 at whole numbers and a half, 0 at whole numbers. */
inline double tri(double v) { return 1 - abs(fr(v) * 2 - 1); }
inline V3 mix3(const V3& a, const V3& b, double v, double y = 0, double z = 0) { return {lerp(a[0], b[0], v), lerp(a[1], b[1], v) + y, lerp(a[2], b[2], v) + z}; }

// ---- where things are in a pose -----------------------------------------------------------------------------------------------------------------
/** The leg length the poses of a skeleton go by, as the solver has it. */
double legOf(const Skel& s);
struct BoneAt { Vec3 p; Quat q; };
/** Where a bone's joint is and how it lies, by what the pose has turned so far (what the solver does after it is not in it). */
BoneAt bone(const APose& p, std::string_view name);
/** Where a point that rides on a bone is; `at` is where it is as the animal is modelled. */
Vec3 point(const APose& p, std::string_view name, const Pt& at);
/** The trunk turned nose up by so many degrees about a joint of its own, which stays where it is: a body on two legs rocks about its hips. */
void tilt(APose& p, double deg, std::string_view about = "LeftThigh");
/** The tail let down on the ground, `k` of the way, joint after joint: `r` how thick it is there (0 its root, 1 its end), `under` how much lower the solver brings a lying body than the pose has it. */
void drape(APose& p, double k, double under, const Fn<double(double f)>& r);
/** The same round to its left: a tail that swings one way sends the head the other. */
void swivel(APose& p, double deg, std::string_view about = "Hips");
/** A foot brought to a place in the world, `k` of the way from where the pose has it. */
void put(APose& p, std::string_view id, const Vec3& at, double k = 1);
/** The body let down (or up) until the lowest of some points of it lies on the ground, `k` of the way: a bone, and where the point is as modelled. */
void settle(APose& p, double k, const Named<V3>& pts, double over = 0);
struct Neck { Doubles up, long_; };
/** How steeply each bone of the neck goes up as it is modelled, degrees, and how long it is. */
const Neck& neckOf(const Skel& s);
/**
 * The neck laid along a line, `k` of the way from how it is: for every bone of it where it points in the world (degrees
 * up and to its left) by how far up the neck it is (0 to 1), and then how the head is turned from how it is modelled.
 * `own`: in the space of the trunk, for one that lies on its side.
 */
void lay(APose& p, double k, const Fn<V2(double f, int i)>& to, const Turn& head, bool own = false);
/** The mouth of a skeleton as it is modelled, for `seek`; a species keeps it with its places: `s.kept.set(Mouth{…})`. */
struct Mouth { Vec3 at; };
/**
 * The mouth brought to a height over the ground (leg lengths), `k` of the way: `way(v)` poses neck and trunk for `v` 0
 * (as it is) to 1 (as low as they go), and the first `v` that gets there is found.
 */
double seek(APose& p, double k, double y, const Fn<void(double v)>& way);
/** A slow wave up the neck, the head coming last: degrees up and to its left all together, `at` in rounds. */
void sway(APose& p, double up, double left, double at, double turns = 0.35);
/** The tail thrown to a side by `turn(f)` degrees a bone, `f` 0 at its root and 1 at its end: what goes down it takes time. */
void lash(APose& p, const Fn<double(double f)>& turn, const Fn<double(double f)>& up = {});
/** Feet that roll off their toes: what a gait calls `tip` lifts the ball of the foot while the ends of the toes stay where they are. `toe` is how long the toes are, in the animal's own units; `which` 'hind' or 'all'. */
void roll(APose& p, double toe, std::string_view which = "all");
/** What goes up comes down no faster than it falls: the height of a leap, in leg lengths, that is `seconds` of its clip in the air. */
double rise(const ClipContext& a, double seconds);

// ---- the middle line, for paint and for what lies along it ---------------------------------------------------------------------------------------
struct Along { double s = 0, round = 0, far = 0, over = 0; };
/** The line from the end of the tail (`s` under 0) over the root (0) to the head: where along it a place is, and how far round it (90 the back, 0 the side, -90 the belly). */
class Line {
  Doubles d;
  int n = 0;
 public:
  double from = 0;
  double to = 0;
  /** Where along it the joints are. */
  Rec<double> at;

  Line() = default;
  explicit Line(const Skel& s, const Fn<double(const Str& name)>& down = {});
  /** Where along it a place on the back is, by how far ahead it is alone: over a hollow the nearest place of the line jumps from one side of it to the other. */
  double behind(double z) const;
  Along on(double x, double y, double z) const;
};
/** What the paint has to know of the body it is on, kept by the traits: a coat is painted again without being built again, and then it is worked out anew. */
template <class F> const auto& chart(const Traits& t, F make) { return t.kept.get<std::decay_t<decltype(make(t))>>([&] { return make(t); }); }

// ---- the hide ------------------------------------------------------------------------------------------------------------------------------------
/** A pattern: over 0 in a mark, by how deep in it, under 0 outside. `s` along the body, `r` degrees round it, `side` its left or its right. */
using Field = Fn<double(double s, double r, double side, double seed)>;
const Rec<Field>& FIELDS();
/** The field of a pattern, the plain one for a name that has none. */
const Field& fieldOf(std::string_view pattern);
struct HideLook {
  /** From one scale to the next, units. */
  double size = 0;
  /** Degrees round the body from which it is dark above, light below, and all belly. */
  double back = 58;
  double light = -8;
  double belly = -36;
  /** How much of a line there is between the scales (1). */
  double ink = 1;
  /** The tiles under the belly, from one to the next. */
  double tile = 0.034;
};
/** What is known of the last scale painted. */
struct Scale { double id = 0, gap = 0, s = 0, round = 0, x = 0, y = 0, z = 0; };
/**
 * The hide at a place: every scale has one colour, that of its middle, so a border runs along the scales as it does on a
 * living one. The back dark, the flank `coat`, the belly light with tiles across it, `mark` where the pattern is and
 * `rim` along its edge. `field` where nothing is said: that of the pattern. Gives the scale, for what is painted over it.
 */
Scale hide(Spot& p, const Rec<RGB>& c, const Line& L, const Traits& t, const HideLook& o, const Field& field = {}, bool legs = false);
/** Bars round a leg, by its height, for a hide whose pattern has bars. */
void legBars(Spot& p, const Scale& scale, const Rec<RGB>& c, const Traits& t, double gap, double from, double to);
/** Broad plates one under the other down the front of a foot and along the toes, as a bird has them. */
void shingles(Spot& p, const Rec<RGB>& c, double v, double gap, double much = 1);

// ---- skulls ----------------------------------------------------------------------------------------------------------------------------------------
/** The outline of a skull at a place of its length, in its own measures: the middle of it, half its width, up and down from there. */
struct Prof { double z = 0, y = 0, w = 0, up = 0, dn = 0; };
/** Places of a head or a jaw by its own line: to the side, up and ahead. */
struct Place : Fn<V3(double x, double y, double z)> {
  using Fn<V3(double, double, double)>::Fn;
  using Base::operator();
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};
/** The outline between its places. */
Prof wide(const List<Prof>& q, double z);
/** Places of the head by its own line: to the side, up and ahead of its joint, with the face `nod` degrees down as it is modelled. */
Place headFrame(const V3& at, double size, double nod = 0);
/** Places of the lower jaw, let down by `open` degrees about its hinge as it is modelled. */
Place jawFrame(const Place& h, const V2& hinge, double open);
struct TeethOptions { double inn = 0.84, lean = -0.25, thick = 0.27; };
/** Teeth along the lips of an outline, both sides: from `a` to `b` along it, `n` of them, each `size(f)` long. They stand in the skin at `inn` of the half width. */
void teeth(Kit& k, const Place& h, const List<Prof>& q, std::string_view bone, double a, double b, int n, const Fn<double(double f)>& size, const TeethOptions& o = {});
double hsOf(const Place& h);

// ---- the head, by its outline -------------------------------------------------------------------------------------------------------------------------
/** A skull in its own measures: the upper jaw and the lower (as they lie shut), the corner of the mouth and the end of the snout, the eye, the nostril, the hinge, teeth above and below. */
struct Skull {
  List<Prof> top, low;
  double corner = 0;
  V3 eye{};
  double eyeR = 0;
  V3 look{};
  V3 nostril{};
  double nr = 0;
  V2 hinge{};
  /** From where to where, how many (0: it has none), how long. */
  struct Teeth { double from = 0, to = 0; int n = 0; double len = 0; } teeth;
  double brow = 0;
  double cheek = 0;
};
inline Prof P(double z, double y, double w, double up, double dn) { return {z, y, w, up, dn}; }
/** How far the mouth is open and how far down from level the head looks as it is modelled, degrees. */
inline constexpr double OPEN = 10, NOD = 4;
/** A skull where it is: `H` and `J` give places of it and of its jaw, `hs` how big it is. */
struct Head {
  double hs = 1;
  Place H, J;
  Skull skull;
};
/** The head and the jaw, brows, cheeks, eye sockets, nostrils and the mouth cut between them. */
void skullFlesh(Kit& k, const Head& b, double sag = 0.002);
/**
 * To be called when all else of a pose is said: a long jaw that opens near the ground does not go into it. A muzzle that
 * the solver brings down stays as much higher as the jaw hangs under it; a head that the pose itself let down looks up.
 */
void chin(APose& p, const Head& b, Opt<double> over = {});
/** Every clip of a set with something done after it. */
OwnClips after(const Named<AnimalClip>& set, const Fn<void(APose& p)>& then);
struct SkullLook { bool round = false; bool bar = false; double teeth = 1; double lid = 10; bool low = true; };
/** Eyes, teeth and tongue. */
void skullParts(Kit& k, const Head& b, const SkullLook& o = {});
struct FaceLook {
  bool band = true;
  /** Where along the head its beak begins; 0 for none. */
  double beak = 0;
  Opt<double> size;
  double ear = 0.078;
};
/** The head by its own measures: how far out, up and ahead of its joint. */
void face(Spot& p, const Rec<RGB>& c, const Head& b, const FaceLook& look = {});

// ---- feet ------------------------------------------------------------------------------------------------------------------------------------------
struct Toe { Str name; double way = 0; double long_ = 0; double r = 0; };
struct ToeLine { V3 a{}, m{}, b{}; };
/** Where a toe goes from and to, on the left foot, and its middle joint. */
ToeLine toeLine(const V3& ball, const Toe& t);
/** The toes of the left foot, each with a pad under every joint: `bone` is the foot's, and a toe has a bone of its own from its middle on if the skeleton has one called by its name. */
void toes(Kit& k, Flesh& f, const V3& ball, const Str& bone, const List<Toe>& list);
/** A claw at the end of each toe of both feet, hooked down and blunt with use. */
void claws(Kit& k, std::string_view foot, const V3& ball, const List<Toe>& list, double len, std::string_view channel = "claw", double drop = 0.5);

// ---- along the back ---------------------------------------------------------------------------------------------------------------------------------
/** A place on the skin, the way out of it, and the way the body goes there. */
struct Rooted : RingPoint { Vec3 d; };
/** The skin where the middle line, `z` on it and going `along`, is left in the direction `round` degrees (90 the back, 0 its left side). */
Opt<Rooted> onHide(Kit& k, const Vec3& z, const Vec3& along, double round, double side = 1, bool trunk = true);
/** A line along the animal, and where on it (0 to 1) each of the joints it goes through is. */
struct Backbone {
  Curve c;
  Rec<double> f;
  double long_ = 0;
  Vec3 way(double v) const { return Vec3(c(min(1, v + 0.01)).sub(c(max(0, v - 0.01))).normalize()); }
};
/** The middle line of the whole animal from the end of its tail to its head as a curve, or through the joints of these names. */
Backbone backbone(Kit& k, const List<Str>& names = {});
struct ThornOptions { double flat = 1; Opt<Skin> skin; int cols = 7; double tip = 0.08; };
/** A horn or a spine that stands on the skin at a place, leaning back by `lean` of its length. */
void thorn(Kit& k, std::string_view channel, const Rooted& q, double len, double r, double lean = 0.4, const ThornOptions& o = {});
/** A round boss of bone in the hide, with a keel or without: `r` half its width, `long_` against that, `high`. In the coat's own mesh, painted as `on`. */
void boss(Kit& k, std::string_view on, const Rooted& q, double r, double long_, double high, double keel = 0);
/** A flat plate of bone that stands on the back, its edge drawn by `line` ([ahead, up] in its own measures, from its root before round its point to its root behind). */
void plate(Kit& k, const Str& on, const Vec3& at, const Vec3& up, const Vec3& ahead, const List<V2>& line, double thick, const Skin& skin, std::string_view sink = "coat");
struct FinOptions { double thick = 0, gap = 0, from = 0; Fn<double(const Vec3& p)> on; double lean = 0.12; };
/**
 * A sail on the back: skin between spines that stand on the middle line, `high` over a place of it. A spine every `gap`
 * along it, counted from `from` as `on` measures it. Two sides of one sheet, thick at the spines.
 */
void fin(Kit& k, std::string_view on, const List<Str>& names, const Fn<double(const Vec3& p)>& high, const FinOptions& o);
struct RowOptions {
  Fn<Vec3(double f)> way;
  Fn<double(double f)> len;
  Of<double(double f)> wide;
  Fn<Vec3(double f)> flat;
  SkinAlong skin = Skin{};
  double droop = 0;
  double thick = 0.16;
  double tip = 1;
};
/** Feathers in a row along a line, each a flat blade with a round end: which way, how long and how wide by how far along the row it is. */
void row(Kit& k, std::string_view on, const Fn<Vec3(double f)>& line, int n, const RowOptions& o);

// ---- the egg ------------------------------------------------------------------------------------------------------------------------------------------
struct Egg { double r = 0.3, h = 0.38, rim = 12; };
/** The colours of the shell: a species with an egg has these channels. */
const Rec<ChannelLook>& EGG_LOOKS();
/**
 * An egg for a hatchling: two bones like an arm folded on itself, so that turning them puts the shell anywhere while the
 * animal climbs out of it, one for the shell and one for its cap. As it is modelled the shell is a crumb inside the
 * body, out of sight; the clips with an egg in them make it as big as it is (`eggAt`). The skeleton keeps what it is.
 */
void eggBones(Skel& s, const Egg& e);
/** The shell itself, cracked round where it opens. */
void eggShell(Kit& k);
/** A thing of size `s` stood at `p` with its z along `z`. */
Mat4 facingTo(const Vec3& p, const Vec3& z, const V3& s);
/** The egg put at a place in the world (its middle), turned, its cap open by so many degrees, `big` of its size (0: gone). To be called last, when the trunk is where it will be. */
void eggAt(APose& p, const Vec3& at, const Quat& turn, double cap, double big = 1);
struct Hatchling {
  /** As it lies in the egg, `k` of the way from how it stands: the trunk stays over its middle. */
  Fn<void(APose& p, double k)> curl;
  /** Its feet and what else belongs to a leap, `air` of the way off the ground. */
  Fn<void(APose& p, double air, double crouch)> leap;
  /** How it stands in the open shell, `k` of the way, if its head does not come over the edge as it is. */
  Fn<void(APose& p, double k)> stand;
  /** What it says. */
  Fn<void(APose& p, double open)> jaw;
  Fn<void(APose& p)> after;
};
/** Out of the egg: it rocks, it cracks, the cap goes up and over, a head comes out and looks round, and it hops over the rim. And sitting in the open egg, which nobody has to leave at once. */
OwnClips hatching(const Hatchling& y);

// ---- what they all can wear --------------------------------------------------------------------------------------------------------------------------
/** Horns and bosses that stand where something is worn are left out: `under` says where. The great plates stay (cloth is cut for them) unless `tall`. */
void clearAway(Kit& k, const Fn<bool(const Vec3& p)>& under, bool tall = false);
/** A point no nearer to the skin than `off`. */
Vec3 clearOf(Kit& k, const Vec3& p, double off, bool trunk = true);
/** A ring of its own: round `axis` at `c`, `R` wide and `r` thick. */
void hoop(Kit& k, std::string_view channel, const Vec3& c, const Vec3& axis, double R, const Girth& r, const Skin& skin, int n = 16);
/** Something round stood on a place: a stud, a rivet, a disc. `r` across, `h` high. */
void stud(Kit& k, std::string_view channel, const RingPoint& q, double r, double h, const Skin& skin, int rows = 5);
/** A knuckle bone from `a` to `b`: a shaft with two knobs at each end. */
void knuckle(Kit& k, std::string_view channel, const Vec3& a, const Vec3& b, double r, const Skin& skin);
/** A feather hung by its quill: a flat blade with a shaft, and another colour at its end. */
void plume(Kit& k, const Str& channel, const Str& tip, const Vec3& a, const Vec3& d, const Vec3& side, double len, double wide, const Skin& skin);
/** A piece of cloth or hide on the back as a map: places of it by `u` along the body (0 behind, 1 before) and `v` across (-1 its left hem, 0 the spine, 1 the right one), and the way out of it. */
class ChartOf {
  Sheet grid;
  Vec3 at(double u, double v) const;
 public:
  explicit ChartOf(Sheet grid) : grid(std::move(grid)) {}
  RingPoint operator()(double u, double v, double off = 0) const;
};
inline ChartOf chartOf(const Sheet& grid) { return ChartOf(grid); }
struct LanternLook { Str iron, glass, flame; };
/** A lantern that hangs from a hook at `c`: `S` high. Iron, glass and a flame. */
void lantern(Kit& k, const Vec3& c, double S, const Skin& skin, const LanternLook& o);
/** A horn as it was drawn: its line, half its width at the root and how much of that is left at its tip. */
struct HornLine { Curve c; double r = 0; double tip = 0; double len = 0; Skin skin{}; };
/** A horn of the head or the hide, remembered for what is put on horns (`hornsOf`). */
void horn(Kit& k, const Pts& pts, double r, const Skin& skin, const SpikeOptions& o = {});
/** The horns of the animal that is being dressed. */
const List<HornLine>& hornsOf(const Kit& k);
/** A flower: a ring of petals that open towards `n`, and its heart. `r` half its width. */
void bloom(Kit& k, const Vec3& p, const Vec3& n, double r, std::string_view petal, std::string_view heart, const Skin& skin, int petals = 6);
/** A round bell that hangs from `c`: `r` half its width. */
void jingle(Kit& k, const Vec3& c, double r, const Skin& skin, std::string_view metal, std::string_view dark);
/** A tassel that hangs from `c`: a knot and a brush of threads, `len` long. */
void tassel(Kit& k, const Vec3& c, double len, const Skin& skin, std::string_view knot, std::string_view thread);
/** What a seat is made of, by channel. */
struct Tack { Str pad, trim, leather, dark, brass, iron; };
struct Seat {
  /** Places of it: to its left, up and ahead of its middle. */
  Fn<Vec3(double x, double y, double z)> S;
  Skin skin{};
  double r = 0;
  double t = 0;
  Vec3 top, up, ahead;
  double z0 = 0;
  double z1 = 0;
  double low = 0;
  Sheet pad;
};
struct SeatOptions { double long_ = 1; double reach = 1.5; Pt girth; bool grip = true; double high = 1; };
/**
 * A saddle on a back at `z`, for something `r` across: a felt pad, leather flaps, a hollow seat with a cantle and a grip,
 * a girth with a buckle on each side and stirrups. It lies in the slope of the back. The rider's place (`rider`) is in it.
 */
Seat seat(Kit& k, double z, double r, const Tack& m, const SeatOptions& o = {});
/** `low`: how much of a place goes with the jaw. */
struct MuzzlePoint : RingPoint { double low = 0; };
/** The head's own outline round both jaws at `z`: from the top round by the left, `off` out from it. For what is strapped round a snout: it keeps to both jaws as they open. */
List<MuzzlePoint> muzzleRing(const Head& b, double z, double off, int n = 28, double tiltBy = 0);

}  // namespace fx::animals::dinosaurs
