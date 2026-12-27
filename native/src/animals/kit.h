#pragma once
#include "../core/builder.h"
#include "../core/prims.h"
#include "flesh.h"
#include "types.h"

namespace fx::animals {

/** A `lathe` profile written from the top down, turned round: from the bottom up its outside is its outside (the other way it is shaded as an inside, dark). */
List<V2> turned(List<V2> p);
inline Vec3 v3(const Pt& p) { return p; }

/** The looks of what every animal may have; a species' own `channels` go over them. Colours are its `colors` by name, or a hex. */
const Rec<ChannelLook>& CHANNELS();

struct Anchor {
  Str bone;
  Vec3 at;
  Vec3 up;
  Vec3 ahead;
  /** How big things are there: the half width of the head for a hat, of the neck for a collar. */
  double r = 0.1;
};
struct EyeOptions {
  /** Where the left eye's middle is; the other is its mirror image. */
  V3 at{};
  double r = 0;
  /** Which way the left one looks out of the head: [0.5, 0, 1] ahead and a little out, [1, 0, 0.2] sideways. */
  V3 dir{};
  /** How much of the ball the coloured part takes, 0 to 1, and the pupil of that. */
  double iris = 0.6;
  double pupil = 0.5;
  /** A 'round' pupil, an upright 'slit' (a cat's), or a level 'bar' (a goat's, a horse's). */
  Str shape = "round";
  /** How far the upper lid is down as it stands, degrees from wide open (0): 20 is calm, 40 is sleepy. */
  double lid = 12;
  /** The lid's line tipped towards the nose, degrees: on eyes that look ahead over 0 looks meek and under 0 grim (look at it on eyes at the sides). */
  double slant = 0;
  /** The dark line round the eye: how wide, in eye radii, 0 for none. */
  double rim = 0.22;
  double glint = 0.24;
  /** Its bones; for a species with eyes of its own names. */
  Str bone;
  Str lidBone;
};
struct EarOptions {
  /** The left ear: from its root to its tip, three points or more. */
  List<V3> line;
  /** Which way it opens. */
  V3 face{};
  /** Its half width along it (0 the root, 1 the tip); a number is the widest of a pointed ear. */
  Of<double(double v)> wide;
  /** How deep it is cupped, as a share of its width. */
  double cup = 0.6;
  double thick = 0.008;
  /** Default: the ears of `Roles`. */
  Opt<List<Str>> bones;
  int rows = 9;
};
/** `Skin | ((p: Vector3) => Skin)`, or nothing. */
using SkinOpt = Opt<SkinAt>;
struct LockOptions {
  double len = 0;
  double wide = 0;
  /** How thick against how wide. */
  double thick = 0.35;
  /** How far it bends down on its way, in its own lengths. */
  double droop = 0;
  /** Bends to the side, in its own lengths. */
  double curl = 0;
  /** The way across it (default: along the skin). */
  Pt flat;
  SkinOpt skin;
  int points = 5;
  /** A sink or a channel of its own in place of the coat's. */
  Str sink;
  Str on;
  /** Its widest place, 0 to 1 along it. */
  double belly = 0.3;
};
/** `LockOptions & { gap, rise, seed, way, vary }`, in this order. */
struct ShagOptions {
  double len = 0;
  double wide = 0;
  double thick = 0.35;
  double droop = 0;
  double curl = 0;
  Pt flat;
  SkinOpt skin;
  int points = 5;
  Str sink;
  Str on;
  double belly = 0.3;
  double gap = 0.02;
  double rise = 0.35;
  double seed = 0;
  Fn<Vec3(const Vec3& p, const Vec3& n)> way;
  double vary = 0.5;
  LockOptions lock() const { return {len, wide, thick, droop, curl, flat, skin, points, sink, on, belly}; }
};
/** A vertex of the skin, as `shag` asks about it. */
struct ShagAt { double x, y, z; std::string_view part; double s, round; Vec3 n; };
struct SpikeOptions {
  double tip = 0.08;
  int rings = 0;
  double deep = 0.09;
  /** 0: eight, by how fine the animal is. */
  int cols = 0;
  double flat = 1;
  Vec3 up{0, 1, 0};
  int steps = 0;
};
struct BeadOptions { int rows = 8; int cols = 12; Fn<void(Vec3& p)> warp; Pt turn; };
struct ClawsOptions { double drop = 0.45; Str channel = "claw"; Pt ahead; };
struct RingPoint { Vec3 p; Vec3 n; };
struct RingOptions {
  /** Measured on these alone: a tail without the thigh beside it, one leg without the other. */
  Opt<Forms> of;
  /** Measured from this far outside inwards, so that a ring round a muzzle lies over the gap of the mouth. */
  double shut = 0;
  /** Not measured at all, but a circle of this half width: round what is drawn as a mesh of its own, which the flesh does not know (a mouse's tail). */
  double tube = 0;
};
/** A point of an edge of cloth, and the bones that move it. */
struct Seam { Vec3 p; Skin skin; };
struct StrapOptions {
  double wide = 0;
  double thick = 0;
  Of<double(const Vec3& p)> off;
  int cols = 28;
  bool limbs = false;
  /** Open: [from, to] in degrees, 0 the top, round by the left. */
  Opt<V2> arc;
  bool round = false;
  Fn<Skin(const Vec3& p)> skin;
  /** Each of its edges lies on what is under it. */
  bool lie = false;
  Opt<Forms> of;
  double shut = 0;
  double tube = 0;
  /** `{ …, ...k.throat() }`: `StrapOptions{.wide = w, .thick = t}.with(k.throat())`. */
  StrapOptions with(const RingOptions& o) const { StrapOptions s = *this; if (o.of) s.of = o.of; if (o.shut) s.shut = o.shut; if (o.tube) s.tube = o.tube; return s; }
  RingOptions ring() const { return {of, shut, tube}; }
};
struct PressOptions { const List<Vec3>* nor = nullptr; bool band = false; bool free = false; };
/** `side` is 1 on the left, -1 on the right. */
struct CoverOptions {
  Of<double(double f, int side)> reach;
  double off = 0.008;
  double thick = 0.008;
  int rows = 0;
  int cols = 0;
  bool hang = true;
  double flare = 0.06;
  Str hem;
  bool over = false;
  Of<double(double f, int side)> to;
  double loose = 0.008;
  Fn<double(double f, double v, int side)> wave;
  Fn<Skin(const Vec3& p)> skin;
};
struct ClothOptions {
  double off = 0.006;
  double thick = 0.006;
  int even = 3;
  int keep = 0;
  Str hem;
  Fn<Skin(const Vec3& p)> skin;
  bool press = true;
  Opt<Forms> of;
};
/** Rows of points. */
using Sheet = List<List<Vec3>>;
struct ShellOptions {
  int even = 0;
  Str hem;
  Girth edge = 0.006;
  bool press = true;
  /** Another channel knitted into the same cloth. */
  struct Also { Str channel; Fn<double(const Vec3& p, std::string_view part, const Prim& form)> where; } also;
};
struct CordOptions { bool closed = false; int cols = 8; bool caps = true; Vec3 up{0, 1, 0}; bool flip = false; double per = 4; };
struct AnchorOptions { Str bone; Pt at; Pt up; Pt ahead; double r = 0.1; };
struct StandOptions { double up = 0, ahead = 0, left = 0, tilt = 0; double scale = 0; };

/** A smooth way through points, by how far along it (0 to 1). */
class Curve {
  List<Vec3> p, T;
  Doubles len;
  double all = 1;
 public:
  Curve() = default;
  explicit Curve(List<Vec3> points);
  Vec3 operator()(double f) const;
};
inline Curve curve(const Pts& p) { return Curve(p); }

/** Whether a tag (`Spot.on`) is hair of some kind, or a spine. */
bool isHair(std::string_view on);

/** What a species and what an animal wears are drawn with: the body as it stands, meshes to draw into, and the usual pieces. */
class Kit {
 public:
  MeshBuilder mesh;
  /** Which vertices of the coat's extra meshes are what (`Spot.on`), and where their colour is taken from if not where they are. */
  struct Tag { Str sink; int from = 0; int to = 0; Str on; Pt at; double tip = 1; };
  List<Tag> tags;
  /** Dark lines round the eyes, for the paint. */
  struct Rim { V3 at{}; double r = 0; double wide = 0; };
  List<Rim> rims;
  /** One that may not be there: `k.anchors.find("girth")`; one that has to be: `k.need("girth")`. */
  Rec<Anchor> anchors;
  /** The skin as it was meshed (not there yet in `flesh`). */
  std::shared_ptr<const FleshMesh> skinMesh;
  Skel& skel;
  Flesh& flesh;
  const Traits& traits;
  double detail = 1;
  /** What the species' own files keep by it (`WeakMap<Kit, …>`). */
  Kept kept;

  Kit(Skel& skel, Flesh& flesh, const Traits& traits, double detail = 1);
  Kit(const Kit&) = delete;
  Kit& operator=(const Kit&) = delete;

  /** A slider, 1 where nothing is said. */
  double b(std::string_view name) const { const double* v = traits.body.find(name); return v ? *v : 1; }
  Str opt(std::string_view name) const { const Str* v = traits.options.find(name); return v ? *v : Str(); }
  V3 j(std::string_view name) const { return skel.j(name); }
  /** Points from a joint, their distances times `scale`: `const auto h = k.local("Head", k.b("head")); h(0, 0.05, 0.1)`. */
  struct Local { V3 j; double scale; V3 operator()(double x, double y, double z) const { return {j[0] + x * scale, j[1] + y * scale, j[2] + z * scale}; } };
  Local local(std::string_view bone, double scale = 1) const { return {j(bone), scale}; }
  /** Columns of a grid by how fine the animal is built. */
  int n(double cols) const { return static_cast<int>(max(4.0, fx::round(cols * sqrt(clamp(detail, 0.2, 2))))); }
  Sink& sink(std::string_view channel) { return mesh.sink(channel); }
  /** What the animal itself has of a channel, whether it is being drawn or being dressed (`(k.fur ?? k.mesh).sinks.get(…)`): null if nothing. */
  Sink* drawn(std::string_view channel) { return drawnIn(own(), channel); }
  /** `k.fur ?? k.mesh` */
  MeshBuilder& own() { return fur ? *fur : mesh; }
  static Sink* drawnIn(MeshBuilder& m, std::string_view channel) { auto* s = m.sinks.find(channel); return s ? s->get() : nullptr; }
  /** All of it to one bone. */
  Skin on(std::string_view bone) const { return skel.skin({{Str(bone), 1.0}}); }
  /** The bones that move the skin at a point: for what lies on it. (Functions kept in the kit, to be handed on and to be changed for a while: `k.trunkAt = k.skinAt`.) */
  Fn<Skin(const Vec3& p)> skinAt, trunkAt;
  /** For what is worn round the neck: as `trunkAt`, with the head's share given to the neck's last bone, so that a collar does not go along with a chin that is near it. */
  Fn<Skin(const Vec3& p)> neckAt;
  /** What a band round the neck is measured on (`ring`, `strap`): nothing said, as for any band round the trunk, or the neck's own flesh where the species has drawn it as a limb. */
  RingOptions throat();
  /** Along a chain of bones, by how far along a line through their joints a point is. */
  Fn<Skin(const Vec3& p)> chain(const List<Str>& bones) const;
  /** Twice: for the left (`s` 1) and the right (-1) side; `side` is what the names of its bones begin with. */
  template <class F> void sides(F draw) {
    static const Str L = "Left", R = "Right";
    if constexpr (std::is_invocable_v<F&, int, const Str&>) draw(1, L), draw(-1, R);
    else draw(1), draw(-1);
  }
  /** What is drawn has the coat's colours where it is (or all of it those at `at`, with its end `tip` times as light). `on` is what the paint is told it is (`Spot.on`). */
  void coat(std::string_view on, const Fn<void(Sink& sink)>& draw, const Pt& at = {}, double tip = 1, std::string_view sink = "coat");
  /** Both eyes, with their lids on the lid bones. */
  void eye(const EyeOptions& o);
  /** Both ears: a cupped shell on the ear bones, its back painted as 'ear' and its inside as 'earIn'. `only` "Left" or "Right", for a torn or a lopped pair. */
  void ear(const EarOptions& o, std::string_view only = "");
  /** One lock of fur, a feather's plainest form, a tuft: rooted at a point, going `dir`, ending in a point. It has the coat's colour at its root. */
  void lock(const Pt& root, const Pt& dir, const LockOptions& o);
  /**
   * Locks strewn over the skin where `where` says (0 to 1: how thickly), `gap` apart, each the way `way` says or the way
   * the form it is on runs, `rise` of it out from the skin (0.35).
   */
  void shag(const Fn<double(const ShagAt& p)>& where, const ShagOptions& o);
  /** Which way the fur lies at a point of a form: along it from its first key to its last. */
  Vec3 flow(int form, const Vec3& p, const Vec3& n) const;
  /** A tapering, bent spike: a claw, a horn, a tusk, a spine. `rings` presses that many rings into it. */
  void spike(std::string_view channel, const Pts& pts, double r, const SkinAlong& skin, const SpikeOptions& o = {});
  /** A round thing: a nose, a bead, a pad. `r` one half width or three. */
  void bead(std::string_view channel, const Pt& at, const Radius& r, const SkinAt& skin, const BeadOptions& o = {});
  /** Claws in a row at the front of a foot, on both sides: `at` the left foot's, `bone` without its side. */
  void claws(std::string_view bone, const List<V3>& at, double len, double r, const ClawsOptions& o = {});
  /** A hoof on each foot of a pair: `at` the middle of its sole on the left foot, `r` [half width, half length], `h` its height; `cloven` in two. */
  void hoof(std::string_view bone, const V3& at, const V2& r, double h, bool cloven = false, std::string_view channel = "hoof");
  /** Teeth along a line, pointing `dir`; `size` may differ along it (0 to 1). On the head's bone above, the jaw's below. */
  void teeth(const Pts& line, int n, const Of<double(double f)>& size, const Pt& dir, std::string_view bone, bool mirrored = true);

  // ---- measures of the body, for what is worn ------------------------------------------------------------------------------------------------
  /**
   * The body's outline where a plane cuts it: `n` points round `centre` (which lies inside), `off` out from the skin,
   * from the top round by the animal's left. `limbs` false measures the trunk without its legs, as a girth goes round it.
   */
  List<RingPoint> ring(const Pt& centre, const Pt& normal, int n = 24, double off = 0, bool limbs = false, const RingOptions& o = {}) {
    return ringBy ? ringBy(centre, normal, n, off, limbs, o) : ownRing(centre, normal, n, off, limbs, o);
  }
  /** The forms that go with some bones and the rest of the limb they are in: `only({"Tail1"})`, `only({"LeftHand"})`. For `ring`, `strap` and `shell`, so that they measure that and nothing near it. */
  Forms only(const List<Str>& bones);
  /** The animal's own meshes while it is being dressed: the fur that what is worn lies on. */
  MeshBuilder* fur = nullptr;
  /** Kinds of this animal's own (what `coat` is told they are) that give way under what is worn as fur does, besides hair and feathers: spines, plates, a sail, a crest. The species names them where it draws them. */
  std::unordered_set<Str> yields;
  /**
   * Fur, spines and the feathers of the body that would stick out through what is worn give way: a lock that grows under
   * it is drawn into the skin, one that only comes over it is laid flat under it, however far it stands off. `pts` are
   * points of the cloth (or of the skin under it) and `near` how far round each of them it reaches; `nor` the ways out of
   * it there, if they are known. `band`: a strap, under which fur is pressed down and comes out again. `strap`, `cover`
   * and `shell` do it by themselves; call it for cloth and plates laid on in another way.
   */
  void press(const List<Vec3>& pts, double near, const PressOptions& o = {}) { if (pressBy) pressBy(pts, near, o); else ownPress(pts, near, o); }
  /**
   * A strap, a collar, a girth: a band of `wide` and `thick` round the body where a plane cuts it. `arc` in degrees leaves
   * it open: [from, to], 0 the top, round by the left. `lie`: each of its edges lies on what is under it, as a collar does
   * on a neck that widens (without it the band stands upright on the highest place). `of` and `shut` as `ring` has them.
   */
  List<RingPoint> strap(std::string_view channel, const Pt& centre, const Pt& normal, const StrapOptions& o) { return strapBy ? strapBy(channel, centre, normal, o) : ownStrap(channel, centre, normal, o); }
  /**
   * Cloth laid over the back: a coat, a saddle blanket, a caparison. It follows `line` (points inside the trunk, from
   * the hips forward), comes `reach` down each side from the top (reference units, along the body) and hangs straight
   * where the body goes away under it. `hem` thickens its edge. Returns the points of its outside: [row][column], from
   * the left hem over the back to the right one.
   *
   * With `over` it lies over the shoulders, the haunches and folded wings as well as the trunk, drawn tight across what is
   * hollow between them, and goes a little with the legs under it, so that they do not come out through it; `to` then ends
   * it level at a height instead of after `reach` (over a hump, round a big belly), and `loose` is how far it stands off
   * where a leg meets the trunk (0.008). `wave` lays folds into it: how far out it swings at a place, `f` along the body and
   * `v` from the spine (0) to the hem (1).
   */
  Sheet cover(std::string_view channel, const Pts& line, const CoverOptions& o) { return coverBy ? coverBy(channel, line, o) : ownCover(channel, line, o); }
  /**
   * What a species puts in place of these four for a while (`k.press = …` in TypeScript), and what they are of themselves:
   * `const auto was = k.pressBy; k.pressBy = [&](auto& pts, double near, auto& o) { …; was ? was(pts, near, o) : k.ownPress(pts, near, o); };`
   */
  Fn<void(const List<Vec3>& pts, double near, const PressOptions& o)> pressBy;
  Fn<List<RingPoint>(const Pt& centre, const Pt& normal, int n, double off, bool limbs, const RingOptions& o)> ringBy;
  Fn<List<RingPoint>(std::string_view channel, const Pt& centre, const Pt& normal, const StrapOptions& o)> strapBy;
  Fn<Sheet(std::string_view channel, const Pts& line, const CoverOptions& o)> coverBy;
  void ownPress(const List<Vec3>& pts, double near, const PressOptions& o = {});
  List<RingPoint> ownRing(const Pt& centre, const Pt& normal, int n = 24, double off = 0, bool limbs = false, const RingOptions& o = {});
  List<RingPoint> ownStrap(std::string_view channel, const Pt& centre, const Pt& normal, const StrapOptions& o);
  Sheet ownCover(std::string_view channel, const Pts& line, const CoverOptions& o);
  /**
   * A piece of cloth of its own, by its points [row][column]: the corner of a bandana, a bib, a cape, the end of a scarf.
   * It is evened out (`even` times over, 3) and nowhere nearer to the body than `off`; where it hangs clear of it, it
   * stays there. `keep` rows at its start stay as they are (where it is sewn on). Returns the points of its outside.
   */
  Sheet cloth(std::string_view channel, const Sheet& grid, const ClothOptions& o = {});
  /**
   * Cloth that is the skin itself, `off` out from it, wherever `where` is over 0 (in reference units, about how far inside
   * its edge a place is): it bends as the body does and nothing comes through it, whatever plan the animal is of. A
   * jumper, a sock, a hood. `even` draws it smooth over muscles, wrinkles and curls, as thick cloth lies (so many times
   * gone over, 0). `where` is told the part a place is of and its form (`only(…).includes(form)` for one leg alone).
   * `hem` rolls its edges, `edge` thick. `also` knits another channel into the same cloth, wherever its own `where` is over
   * 0: stripes, a yoke, a pattern. Returns the edges, each a closed line.
   */
  List<List<Seam>> shell(std::string_view channel, const Of<double(const Vec3& p, const Vec3& n)>& off, const Fn<double(const Vec3& p, std::string_view part, const Prim& form)>& where, const ShellOptions& o = {});
  /** A roll along an edge of cloth (`shell`), evened out, `r` thick. */
  void hem(std::string_view channel, const List<Seam>& line, const Girth& r);
  /** A cord, a rein, a strap of its own through points, each moved as the skin is there (or as `skin` says). `r` its half width, or two of them, or what they are along it (0 to 1). `per`: how many places it is drawn with for each point (4; 1 where the points are close already). */
  void cord(std::string_view channel, const Pts& pts, const Of<Girth(double f)>& r, const SkinOpt& skin = {}, const CordOptions& o = {});

  /** Where a thing is hung or put, for what is worn and for a game (`Animal.anchor`). */
  Anchor& anchor(std::string_view name, const AnchorOptions& a);
  /**
   * The places every animal has unless its species has put them itself: `hat` (the top of the skull), `neck` (the
   * middle of a collar inside the neck, `ahead` the way the neck goes), `saddle` (the back over the root bone), `nose`,
   * `mouth` (where a thing is carried), `girth` (the middle of the trunk just behind the forelegs), `tail` (the root of the tail).
   */
  void usual();
  /** Where a collar goes: the neck's place, or as much lower down the neck as it takes to be clear of the chin (`need('neck')` is halfway, whatever is there). */
  const Anchor& collar();
  struct Crown : Anchor { double dome = 0; Mat4 m; };
  /**
   * Where a hat sits: at the `hat` place, or as near to it as there is room between the ears, horns and eye stalks (a
   * little ahead of them, as on a donkey), and as wide as that room is (`r`, the inside of its brow band; never more than
   * 0.92 of the head). Its middle lies in the plane of the band, tipped as the skull is there; `dome` is how far the skull
   * rises over that plane inside it, `m` stands a thing on it. Call `cap` to press the hair under it.
   */
  const Crown& crown();
  /** The hair, spines and feathers under a hat give way: over a circle of `r` round a place of the head, square to `up`. */
  void cap(const Pt& at = {}, double r = NaN, const Pt& up = {});
  struct TailAt { Vec3 p, d; double r = 0; Forms of; double tube = 0; Str bone; Skin skin{}; RingOptions ring() const { return {of, 0, tube}; } };
  /**
   * A place on the tail, `f` of the way from where it comes clear of the rump (0) to its end (1): its middle, the way it
   * goes there, half its width, its forms alone (for `strap` and `ring`), and the bone that moves it. `tube` is there where the
   * tail is no flesh but a mesh tagged `tail`: hand it on to `strap` with `of`.
   */
  TailAt tail(double f = 0);
  /** A matrix that stands a thing (made at the origin, +Y up, +Z ahead) on an anchor. */
  Mat4 stand(std::string_view name, const StandOptions& o = {}) const;
  const Anchor& need(std::string_view name) const;

 private:
  /** One lock, spine or feather of the animal that is being dressed: its vertices, its root, how long it is, the vertex furthest from the root; `gone` once it lies in the skin under cloth. */
  struct Strand { Sink* s; int from, to; Vec3 at; double len; int tip; bool gone; };
  Opt<RingOptions> gullet;
  std::unordered_map<Str, Forms> some;
  const MeshBuilder* strandsOf = nullptr;
  List<Strand> strands;
  /** The places the species has put itself. */
  std::unordered_set<Str> placed;
  Opt<Anchor> worn;
  Opt<Crown> skull;
  struct Ends { Curve c; Forms of; double clear = 0; };
  Opt<Ends> ends;

  Opt<Vec3> edge(const Vec3& c, const Vec3& d, const RingOptions& o, double far = 1.5) const;
  Vec3 foot(const Sink& s, int from, int to) const;
  List<Strand>& hair();
  Sheet sewn(std::string_view channel, const Sheet& grid, const Sheet& nor, const List<List<Skin>>& skins, double thick, std::string_view hem = "", bool press = true);
  void laid(const Curve& c, int rows, int half, double off, const CoverOptions& o, Sheet& grid, Sheet& nor, List<List<Skin>>& skins);
  Vec3 snout(const Vec3& p);
  Vec3 within(const Vec3& p) const;
};

}  // namespace fx::animals
