#pragma once
#include "../core/math.h"
#include "skel.h"

namespace fx::animals {

/** Half widths: `number | [number, number] | [number, number, number]`. One is round; two are [to the side, up and down]; three [to the side, up, down] on a tube, and by the three axes on a ball. */
struct Radius {
  double x = 0, y = 0, z = 0;
  constexpr Radius() = default;
  constexpr Radius(double r) : x(r), y(r), z(r) {}
  constexpr Radius(double x, double y) : x(x), y(y), z(y) {}
  constexpr Radius(double x, double y, double z) : x(x), y(y), z(z) {}
  constexpr Radius(const V2& r) : x(r[0]), y(r[1]), z(r[1]) {}
  constexpr Radius(const V3& r) : x(r[0]), y(r[1]), z(r[2]) {}
  constexpr V3 v() const { return {x, y, z}; }
};

/**
 * An animal's body as soft forms that run together: tubes along its bones and balls for its muscles, hollows dug out of
 * them and creases drawn over them, all of it one function that says how far a point is from the skin (under 0:
 * inside). `mesh` draws the skin of it in one piece, legs, neck, tail and all, and `weigh` says which bones move a
 * point of it. What is worn is laid on the same function, so it fits whatever animal it is put on.
 */
struct TubeKey {
  V3 p{};
  /** Half its width: round, or [to the side, up and down], or [to the side, up, down]. On a form that stands upright (a leg) up is its front and down its back. */
  Radius r;
};
struct TubeForm {
  /** What the paint calls it (`Spot.part`). */
  Str part;
  /** The bones it goes with, in order along it. None: it is shape only (a muscle), and moves with what it lies in. */
  List<Str> bones;
  List<TubeKey> keys;
  /** How widely it runs out into what it joins. */
  double k = 0.03;
  /** Which way "to the side" is (default +X). */
  Pt side;
  /** 2 is an oval; higher is boxier. */
  double e = 2;
  /** How long the round ends are, in half-widths (1). Near 0 is a flat end. */
  double cap = 1;
  /** Straight from key to key, with no curve laid through them. */
  bool straight = false;
};
struct BallForm {
  Str part;
  /** "" for none. */
  Str bone;
  V3 at{};
  Radius r;
  double k = 0.03;
  /** Turned, degrees about X, then Y, then Z. */
  Pt turn;
};
/** A hollow: a ball's (`at`, `r`, `turn`), or with `keys` a tube's. */
struct DigForm {
  /** What the paint calls the inside of it (`Spot.cut`). */
  Str cut;
  V3 at{};
  Radius r;
  double k = 0.006;
  Pt turn;
  List<TubeKey> keys;
  Pt side;
  double e = 2;
  double cap = 1;
  bool straight = false;
};
struct MouthForm { V3 corner{}, tip{}; double open = 0; Opt<double> gap; double sag = 0; double k = 0.004; };

/** Numbers to a node of a form (`Prim.d`): p3 side3 up3 rs ru rd s len cap ahead3 … */
inline constexpr int NODE = 20;
struct Bound;
struct Prim {
  Str part;
  int group = 0;
  double k = 0;
  double e = 2;
  /** Nodes along it (a ball is one node). */
  int n = 0;
  Doubles d;
  List<int> bones;
  /** Where along it (in its own length) each bone gives way to the next, and how gently. */
  Doubles cuts;
  double length = 0;
  Vec3 c;
  double R = 0;
  /** Dug out instead of added, and what that is called ("": added). */
  Str cut;
  int mirror = 1;
  double thin = 0;
  /** What `away` passes pieces over by (`bound`), and the piece that was the nearest one last: the next point asked about is mostly next to it. */
  mutable std::shared_ptr<Bound> near;
  mutable int last = 0;
};
/** Some of the forms of a body (`Kit.only`), or all of them. */
class Forms : public List<Prim*> {
 public:
  using List<Prim*>::List;
  /** Those that are in a limb, each limb's together: put in order once. */
  const List<Prim*>& grouped() const;
  void forget() { known = false; }
  bool includes(const Prim& q) const { for (const Prim* p : *this) if (p == &q) return true; return false; }
 private:
  mutable List<Prim*> order;
  mutable bool known = false;
  mutable size_t many = 0;
};

/** Some forms, or nothing said: all of them. */
struct Among {
  const Forms* of = nullptr;
  Among() = default;
  Among(std::nullopt_t) {}
  Among(const Forms& f) : of(&f) {}
  Among(const Opt<Forms>& f) : of(f ? &*f : nullptr) {}
};

/** Where a point lies on a form (`Spot` says what each of them is). */
struct Place {
  /** The form it is on (`TubeForm.part`), how far along it (0 to 1, and in units), the angle round it in degrees (0 to its side, 90 up, -90 under), and which side of the animal. */
  std::string_view part;
  double s = 0;
  double along = 0;
  double round = 0;
  double wide = 0.1;
  /** How far past the form's end it is (on a ball: ahead of its middle), and how wide the form is there: what the pen's strokes are laid by. */
  double past = 0;
  double girth = 0.1;
  int side = 1;
};
struct FleshMesh {
  Floats pos;
  Floats nor;
  std::vector<uint32_t> idx;
  std::vector<uint16_t> si;
  Floats sw;
  /** The form each vertex belongs to, by its place in `forms`; and what is dug there (0: nothing, else 1 + its place in `cuts`). */
  std::vector<uint16_t> form;
  std::vector<uint8_t> dug;
  List<Str> cuts;
  /** Which piece of every form and every dig was the nearest one last, once it was made (`Prim.last`). */
  std::vector<uint16_t> last;
  /** Of one that was thinned (`thinSkin`): the vertex of the whole skin that each is. */
  std::vector<uint32_t> from;
};

/** The bones that move a point, the form it is of (null: none), how far along that and where on it. */
struct Weighed { Skin skin; const Prim* form = nullptr; double s = 0, a = 0, b = 0; };
/** A place of the skin, and the way out there. */
struct Onto { Vec3 p, n; };

class Flesh {
 public:
  Forms forms;
  /** The side of the mesh's cells, reference units. */
  double cell = 0.014;

  explicit Flesh(const Skel& skel) : skel(skel) {}
  Flesh(const Flesh&) = delete;
  Flesh& operator=(const Flesh&) = delete;

  /** Everything drawn inside is drawn on the left (+X) and again on the right, on that side's bones. */
  template <class F> void both(F draw) {
    if (mirroring) return void(draw());
    mirror(true);
    draw();
    mirroring = false;
  }
  /**
   * What is drawn inside joins the trunk (whatever is in no limb) as widely as `k` says and runs into no other limb,
   * however near it is: a leg, a tail that hangs between the legs, a wing.
   */
  template <class F> void limb(std::string_view name, double k, F draw) {
    const int was = begin(name, k);
    draw();
    group = was;
  }
  /** A round or oval limb, neck, trunk or tail through its keys. */
  void tube(const TubeForm& f) { tube(f, ""); }
  /** A ball or an egg: a muscle, a cheek, a hump. */
  void ball(const BallForm& f) { ball(f, ""); }
  /** Dug out of everything: a nostril, an eye's socket, the hollow of an ear. */
  void dig(const DigForm& f);
  /**
   * The mouth: a slit from its corners (`corner`, on the middle line, where the lips meet at the cheek) forward to
   * `tip`, cut right across, `open` degrees wide. The animal is drawn with it a little open, which is what lets the lips
   * part; the clips close it by the same angle (`SpeciesDef.jawOpen`). `gap` is how wide it is at the corner: one and
   * a half cells at least. What is above goes with the head, what is below with the jaw (`weigh`).
   */
  void mouth(const MouthForm& o);
  /** The slits of the mouths made so far get another name (`dug`, `Spot.cut`), so that the paint has a say in them: all of them, or only those called `was`. */
  void cutAs(std::string_view name, std::string_view was = {}) { for (Wedge& w : wedges) if (was.empty() || w.cut == was) w.cut = name; }
  /** A line pressed into the skin (`depth` over 0) or raised on it (under 0) along `line`: between two muscles, a wrinkle, a rib, a vein. With `part`, on that form alone. */
  void crease(const Pts& line, double width, double depth, std::string_view part = "");
  /** Any other shape laid over the whole skin: how far it stands out at a place (reference units), `most` at the most. Curls of wool, scales, the plates of a shell. */
  void relief(Fn<double(double x, double y, double z)> fn, double most);
  /** Finer cells between two places along an axis ('x', 'y', 'z'), `by` times: feet (`y`, 0, 0.08), the head (`z`). The whole slab is finer, so use it where little else is. */
  void finer(char axis, double from, double to, double by = 2);

  /** How far a point is from the skin, by the forms in `list` (all of them if nothing is said). `trunkOnly` leaves out limbs. */
  double at(double x, double y, double z, Among list = {}, bool trunkOnly = false) const { return far(x, y, z, list.of ? *list.of : forms, trunkOnly); }
  double at(const Vec3& p, Among list = {}, bool trunkOnly = false) const { return at(p.x, p.y, p.z, list, trunkOnly); }
  /** The way out of the skin at a point. */
  Vec3& normal(double x, double y, double z, Vec3& out, Among list = {}, bool trunkOnly = false, double e = 0.0015) const;
  Vec3 normal(double x, double y, double z) const { Vec3 n; return normal(x, y, z, n); }
  Vec3 normal(const Vec3& p, Among list = {}, bool trunkOnly = false) const { Vec3 n; return normal(p.x, p.y, p.z, n, list, trunkOnly); }
  /** What bones move a point of the skin, and which form it belongs to: the nearest forms, each by how near it is. `trunkOnly` leaves the limbs out, for a strap round the chest. */
  Weighed weigh(double x, double y, double z, Among list = {}, bool trunkOnly = false) const;
  /** What `weigh` is of itself. */
  Weighed ownWeigh(double x, double y, double z, Among list = {}, bool trunkOnly = false) const;
  /** Set: takes the place of `weigh` for all who ask, the mesh too: a lip, a throat, a wing with bones of its own. */
  Fn<Weighed(double x, double y, double z, const Forms& list, bool trunkOnly)> weighBy;
  /** What is dug out at a point of the skin, if that is what made it ("": nothing). */
  std::string_view dug(double x, double y, double z) const;
  /** The same for a point of the painted skin, to a hair: in what is dug, or on the skin beside it. (`dug` knows it for a vertex, and a line between vertices is the teeth of a saw.) */
  std::string_view cutAt(double x, double y, double z) const;
  /** Lets go of what `hit` and `onto` have kept: the flesh is another from here on, or the animal is done. */
  void forget() const;
  /** The first place out of the body on the way from `from` (inside it) along `dir`; or, from outside, the first place on it. None if there is none within `far`. */
  Opt<Vec3> hit(const Pt& from, const Pt& dir, double far = 2, bool trunkOnly = false) const;
  /** The nearest place of the skin to a point, and the way out there. */
  Onto onto(const Pt& q, bool trunkOnly = false) const { return ontoBy ? ontoBy(q, trunkOnly) : ownOnto(q, trunkOnly); }
  Onto ownOnto(const Pt& q, bool trunkOnly = false) const;
  /** Set: takes the place of `onto` for all who ask, so that what is worn lies on long hair and not in it. */
  Fn<Onto(const Pt& q, bool trunkOnly)> ontoBy;
  /** The skin as one mesh. `detail` 1 is as drawn; 0.5 has cells twice as big. `made` is the mesh of the very same forms and detail, from before: then nothing is measured, and all is as if it had been. */
  std::shared_ptr<const FleshMesh> mesh(double detail = 1, std::shared_ptr<const FleshMesh> made = nullptr);
  /** Where a point lies on a form: its part, how far along it (0 to 1, and in units), and the angle round it (0 to its own side, 90 up). */
  void place(int form, double x, double y, double z, Place& out) const;
  Place place(int form, double x, double y, double z) const { Place p; place(form, x, y, z, p); return p; }
  /** The same for the form a point belongs to (`weigh`), if it belongs to any. */
  void placed(double x, double y, double z, Place& out) const;

 private:
  struct Crease { Doubles pts; int n; double width, depth; V3 lo, hi; Str part; };
  struct Wedge {
    Str cut;
    V3 corner;
    /** Which way it opens (in the side view), and half the angle. */
    double dy, dz, tan, gap, long_;
    /** How far down (or up) the line of the lips goes on the way, for a mouth that is not straight. */
    double sag, k;
  };
  struct Relief { Fn<double(double, double, double)> fn; double most; };
  struct Group { Str name; double k; };
  struct Finer { int axis; double from, to, by; };
  /** Where along a form a point is, and how far to its side and up. */
  struct Hit { double s = 0, a = 0, b = 0, c = 0, r = 0; };
  /** Where a way out of the body ended: the place, and the way out there. */
  struct Found { Opt<Vec3> p, n; };
  /** What was asked, where every form's `last` was after the first step and at the end, and what was found. */
  struct Asked { Doubles ask; std::vector<uint16_t> from, to; Found found; };

  const Skel& skel;
  List<std::unique_ptr<Prim>> own;
  List<Prim*> digs;
  List<Crease> creases;
  List<Wedge> wedges;
  List<Relief> reliefs;
  List<Group> groups{{"trunk", 0}};
  int group = 0;
  bool mirroring = false;
  /** Where the mesh is finer than its usual cell: an axis, from where to where, how many times. */
  List<Finer> fines;
  /** The leg each limb is of (-1: none), and how far apart two legs are kept: known once the skin is made. */
  List<int> legs;
  double slit = 0;
  mutable Hit hits;
  mutable struct To { Doubles d, s, a, b, c, r; int near = 0; } to;
  mutable std::unordered_map<uint64_t, List<Asked>> asked;
  mutable Opt<std::array<List<const Prim*>, 2>> measured;

  double far(double x, double y, double z, const Forms& list, bool trunkOnly) const;
  void mirror(bool on);
  int begin(std::string_view name, double k);
  void add(Prim q);
  void tube(const TubeForm& f, const Str& cut);
  void ball(const BallForm& f, const Str& cut);
  static double away(const Prim& q, double x, double y, double z, double most, Hit& hit);
  double wedge(const Wedge& w, double x, double y, double z) const;
  int nearest(double x, double y, double z, const Forms& list, bool trunkOnly) const;
  Weighed& weigh(double x, double y, double z, Weighed& out, const Forms& list, bool trunkOnly) const;
  template <class F> Found again(const Doubles& ask, bool trunkOnly, F go) const;
  void told(const Prim& q, double x, Place& out) const;
};

/** The four strongest bones of a point. */
void strongest(const Skin& s, uint16_t* si, float* sw);

}  // namespace fx::animals
