#pragma once
#include "clips/quadruped.h"
#include "gait.h"
#include "kit.h"
#include "paint.h"
#include "pose.h"
#include "serpents.h"
#include "types.h"

/**
 * What a crocodile and a lizard have in common: a long body on legs that stand out to the side, a wave that goes
 * through all of it as it walks, scales, spines and plates, and the clips that go with that.
 *
 * The skeleton keeps a `ReptileSkel`: the body's middle line is known closely (as a snake's is: `place`, `wide`, `on`, and
 * `where(p, rep(k))` says of any point how far behind the head's joint it is, `s`, and how far round from the back), so
 * paint, plates, spines and cloth are laid along it even where a tail is curled up.
 *
 *   skeleton: Skel s = sprawler({…}); s.bone("Tongue", "Jaw", …); ReptileSkel& r = rep(s); r.notes = {{"chin", 0.05}, …}; return remember("lizard", t, std::move(s));
 *   flesh, parts, wear: const ReptileSkel& s = rep(k);
 *   paint: const ReptileSkel& s = painted("lizard", t, skeleton);   (its joints: `s.bones.j("Head")`)
 *   clips: const ReptileSkel& s = rep(p.skel);
 */
namespace fx::animals::reptiles {

using serpents::Where;

/** A place of the middle line, from the head's joint back to the end of the tail: where, half its width, how far it goes up and down from there; the joint of a bone that lies here ("": none). */
struct Station { double y = 0, z = 0, w = 0, up = 0, dn = 0; Str bone; };
struct Limb { V3 root{}, mid{}, end{}, ball{}; };
struct ReptileBuild {
  /** `Head`, the neck from the head back (`Neck2`, `Neck1`), `Chest`, `Fore`, `Body` (the root), `Loin`, `Hips`, `Tail1` must be named among them. */
  List<Station> line;
  /** How many bones the tail has. */
  int tail = 10;
  V3 jaw{};
  V3 eye{};
  /** Left ones: the shoulder, the elbow, the wrist, the ball of the hand; the hip, the knee, the heel, the ball of the foot. */
  Limb arm;
  Limb leg;
};
struct Winding {
  /** How far the shoulders and the hips turn, each against the other, degrees; the middle of the back (0.4 of that); the end of the tail (1.6 of it). */
  double girdle = 0;
  Opt<double> mid;
  Opt<double> tail;
  /** How much of a round lies on the tail. */
  double turns = 0.8;
  /** How much of its own turning the head keeps (0: it looks straight ahead all the time). */
  double head = 0;
};
struct ReptileSkel : serpents::SerpentSkel {
  /** Where a bone's joint is on the line. */
  Named<double> sOf;
  /** From the head's joint to the shoulders, the hips, the root of the tail. */
  double neckEnd = 0;
  double hip = 0;
  double tailAt = 0;
  /** What a species wants to remember of its shape. */
  Named<double> notes;
  /** How it winds as it walks and as it runs. */
  struct Winds { Winding walk{.girdle = 13, .tail = 22}, run{.girdle = 19, .tail = 34}; } winds;
  /** The joints, for the paint alone, which has no skeleton to ask (`painted`): without any in what a skeleton keeps. */
  Skel bones;

  /** Where a bone is on the line (`sOf.Hips`). */
  double at(std::string_view bone) const { return sOf.at(bone); }
  /** `notes.chin ?? other` */
  double note(std::string_view name, double other = 0) const { const double* v = notes.find(name); return v ? *v : other; }
};
/** What a reptile's skeleton keeps: refused where `sprawler` has not made it. Hand the skeleton on by moving it, a copy has none. */
ReptileSkel& rep(const Skel& s);
inline ReptileSkel& rep(const Kit& k) { return rep(k.skel); }

/** The skeleton of a sprawling animal. */
Skel sprawler(const ReptileBuild& b);

struct AlongOptions { double k = 0.004; double e = 2; Fn<V3(double s, const V3& r)> wide; };
/** The body in one skin along its line, from `a` to `b` behind the head, on these bones. `wide` changes a place's half widths. */
void along(Kit& k, const Str& part, double a, double b, const List<Str>& bones, int n, const AlongOptions& o = {});
struct TrunkOptions { int neck = 5, body = 9, tail = 7; double e = 2; };
/** The trunk, the neck and the tail: three pieces that lie in each other where they meet. */
void trunk(Kit& k, const TrunkOptions& o = {});
/** One toe: which way (degrees out from straight ahead), how long, how thick at its root. */
struct Toe { double way = 0, long_ = 0, r = 0; };
struct LimbLook {
  /** Half widths: at the root, over the elbow, below it, at the wrist; [along the body, up and down]. */
  List<V2> r;
  /** The hand: half its width, how high. */
  V2 palm{};
  List<Toe> toes;
  /** (0: none) */
  double web = 0;
  /** Discs at the ends of the toes, in half widths of the toe (0: none). */
  double pad = 0;
};
/** Where a toe goes from and to, on the left. */
std::array<V3, 2> toeLine(const V3& ball, const Toe& t, double back = 0.3);
/** Both forelegs ("arm"), or both hind legs ("leg"), from the body to the toes. */
void limb(Kit& k, const Str& kind, const LimbLook& o, double join = 0.03);
/** A claw at the end of every toe. */
void clawed(Kit& k, std::string_view kind, const List<Toe>& toes, double len, double r, int skip = 0);

/** A place of the skin, the way out there, the way to the head. */
struct Upon { Vec3 p, n, d; };
/** A place on the skin itself, `s` behind the head and `round` degrees from the back down its left, and the way out there. */
Upon skinAt(Kit& k, double s, double round, bool trunkOnly = true);
/** One flat three-cornered face. */
void face(Sink& s, const Vec3& a, const Vec3& b, const Vec3& c, const Skin& skin, const Vec3& out);
struct PlateOptions { double lean = 0; double sunk = 0.004; double peak = -0.5; Opt<Skin> skin; };
/** A bony plate with a keel along it that rises towards its hind end: `long_` along the body, `wide` across, `high` at its highest. It lies `sunk` in the skin. */
void plate(Kit& k, Sink& sink, const Upon& at, double long_, double wide, double high, const PlateOptions& o = {});
struct BladeOptions { double lean = 0.45; Opt<Skin> skin; double sunk = 0.008; };
/** A flat blade that stands on the skin: one of the crest along a tail, a comb, a ray. `lean` of its length back. */
void blade(Kit& k, Sink& sink, const Upon& at, double long_, double thick, double high, const BladeOptions& o = {});

// ---- what they wear ------------------------------------------------------------------------------------------------------------------------------
/** Plates, spines and combs (what `coat` drew under these names) give way under cloth and straps as fur does: `Kit.press` lays them flat too. Called once they are drawn. */
void yields(Kit& k, const List<Str>& kinds);
/** A place over the skin: where, the way out, the way to the head, the bones it goes with. */
struct Edge : Upon {
  Skin skin{};
  Edge() = default;
  Edge(const Upon& at, const Skin& skin) : Upon(at), skin(skin) {}
  Edge(const Vec3& p, const Vec3& n, const Vec3& d, const Skin& skin) : Upon{p, n, d}, skin(skin) {}
  /** The same elsewhere: `{ ...q, p }`. */
  Edge to(const Vec3& where) const { Edge e = *this; e.p = where; return e; }
  /** A copy of its place, so far out. */
  Vec3 out(double by) const { return p.clone().addScaledVector(n, by); }
};
Edge onSkin(Kit& k, double s, double round, double off = 0);
struct RugOptions {
  double off = 0.007;
  double thick = 0.007;
  /** 0: by its length. */
  int rows = 0;
  double cols = 26;
  Str hem;
  Opt<double> hemR;
  Fn<double(double f, double e)> fold;
  double press = 0.055;
};
/**
 * Cloth laid over the back from `a` to `b` behind the head, down to `to` degrees round on either side (180: all the way,
 * joined under the belly), with a hem. `fold` lifts places of it (`f` along, `e` -1 to 1 across). The plates and spines
 * under it are pressed flat. Gives its outside, [along][across, from the right edge to the left].
 */
List<List<Edge>> rug(Kit& k, std::string_view channel, double a, double b, const Of<double(double f, int side)>& to, const RugOptions& o = {});
/** A line over the skin through places of it, [behind the head, round]; `n` 0: four to a place. */
List<Edge> line(Kit& k, const List<V2>& at, double off = 0, int n = 0);
/** A flat strap along such a line, `wide` and `thick`. */
void belt(Kit& k, std::string_view channel, const List<Edge>& e, double wide, double thick, bool closed = false);
/** A place and three ways to stand a thing up in: `y` up out of it, `z` ahead. */
Mat4 frame(const Pt& p, const Pt& y, const Pt& z, double scale = 1);
/** Turned on a lathe, its outline written from the bottom up on its outside. */
void lathed(Kit& k, std::string_view channel, const List<V2>& prof, const Mat4& m, const SkinAt& skin, double cols = 22, Fn<void(Vec3& p, double a, int i)> warp = {});
/** A ring of wire or rope. */
void loop(Kit& k, std::string_view channel, const Mat4& m, double R, const Girth& r, const SkinAlong& skin, int n = 18, double tall = 1);
/** Stitches along a line of edges. */
void stitch(Kit& k, std::string_view channel, const List<Edge>& e, double r, int every = 2);
/** Threads hanging from an edge. */
void fringe(Kit& k, const Str& channel, const List<Edge>& e, const Fn<Vec3(const Edge& q, int i)>& way, double len, double r);
struct CuffOptions { double wide = 0; double thick = 0; Opt<double> off; bool round = false; };
/** A ring round each leg (or a pair, "arm", "leg"): on the upper bone (0) or the lower one (1), `f` of the way down it. */
void cuffs(Kit& k, std::string_view channel, const List<Str>& which, int bone, double f, const CuffOptions& o);

// ---- its skin, drawn -----------------------------------------------------------------------------------------------------------------------------
/** Has the paint know of a body: it is asked again long after the body was built, and is told only what that was made from. Gives the skeleton on. */
Skel remember(std::string_view id, const Traits& t, Skel s);
/** The body that is being painted. */
const ReptileSkel& painted(std::string_view id, const Traits& t, Skel (*make)(const Traits& t));
/** Where a spot of paint is along the body and round it. */
inline Where whereabouts(const Spot& p, const ReptileSkel& s) { return serpents::where(p, s); }

// ---- how it moves --------------------------------------------------------------------------------------------------------------------------------
/** As it stands about: neck, head and tail where this one has them. */
void ease(APose& p, const ClipContext& a, double run = 0);
/**
 * The wave a sprawling body walks by, `u` 0 to 1 of a stride (its left hind foot comes down at 0): the shoulders turn to
 * the left as the hips turn to the right, the back between them bows from one side to the other, and the tail carries it on.
 */
APose& wind(APose& p, double u, const Winding& w);
/** The whole body in a bow to its left (degrees from the shoulders to the hips), the tail bent on by `tail`. */
APose& bow(APose& p, double left, double tail);
inline APose& bow(APose& p, double left) { return bow(p, left, left); }
/** A foot put on a place given as the body is modelled, carried along with the trunk as that is moved, turned and rolled: for legs that go with the body, in the water and in the air. Call it when the trunk is where it is to be. */
void place(APose& p, const ClipContext& a, std::string_view id, const V3& at, double k = 1, const LegSet& more = {});
struct TrailWay { double out = 0.3, back = 0.86, down = 0.18; List<Str> ids{"FL", "FR", "HL", "HR"}; };
/** The legs laid back along the body as it swims, `k` of the way. */
void trail(APose& p, const ClipContext& a, double k = 1, const TrailWay& o = {});
/** Lying flat on its belly, `k` of the way, the legs beside it, the chin on the ground (as far as `chin` says). */
void flop(APose& p, const ClipContext& a, double k, double chin = 1);
/** The chin let down until it lies as low as the belly. */
void rest(APose& p, const ClipContext& a, double k);
/** Propped up on its forelegs, the hips on the ground. */
void prop(APose& p, double k, double up = 12);
/** Up on its hind legs by `deg`: the trunk turns about the hips, which stay where they are. */
void rear(APose& p, const ClipContext& a, double deg);
/** On its back, `k` of the way over by its right. */
void over(APose& p, double k);

inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** What every sprawling animal does in its own way, over the clips of the four-legged ones. */
const Clips& SPRAWL();
/** In the water, `k` of the way from standing: its eyes and its nostrils just over y = 0, the tail end deeper by `up` degrees. */
void afloat(APose& p, const ClipContext& a, double up = 6, double high = 0, double k = 1);
struct Reached { Vec3 p; Quat q; };
/** Where places of the trunk, the neck and the head come to, before the solver has laid it down: a chain of bones from the root, with what the pose has turned them. */
Named<Reached> reach(const APose& p, double L, const List<Str>& bones);
/**
 * What the ground does to a clip, called last in every one that has a ground. A long jaw needs room to open in: where it
 * would go into the ground the head is raised until it does not. And a heavy tail follows the trunk only a little as that
 * tips up and down, and lies on the ground where it would go through it, each bone of it by itself, so that it comes down
 * again behind whatever it was lifted over.
 */
void ground(APose& p, const ClipContext& a);
/** `clips` of a few, each done in full: a breed's own. `before` is done before the ground has had its say, `after` when all is said. */
OwnClips dressed(const OwnClips& all, const ClipFn& after = {}, const ClipFn& before = {});
/** The clips of a species: the four-legged ones, a sprawler's over them, its own over those, and `after` every one of them what only this animal has (a tongue that is in). (The file that asks says `bring_animals_clips_quadruped()` first.) */
OwnClips clipsOf(const OwnClips& own, const ClipFn& after = {}, const ClipFn& before = {});

}  // namespace fx::animals::reptiles
