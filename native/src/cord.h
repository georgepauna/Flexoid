#pragma once
#include "props/base.h"
#include "three/math.h"

namespace fx {

struct Object3D;
struct Mesh;
struct Geometry;

/**
 * A rope that moves: the thong of a whip, the line of a grappling hook, a lead rope to a beast's halter, a hose. A
 * prop says it has one (`PropDef.cords`), drawn straight; here it is a chain of points in the scene, and the mesh is
 * bent to go by them.
 *
 *   Cord* cord = cordOf(whip);            // or cordsOf(prop), or cordOf(prop, "rope")
 *   cord->tie(horse, {0, 1.4, 0.9});      // its far end is fast to a thing of the scene, or to a place in it
 *   cord->fly({0, 3, 4}, {.holds = true}); // the end is thrown there, the line running out behind it
 *
 * What a `Flexoid` holds is moved by its own `update(dt)`, and hangs over its ground (`object.position.y`), clear of its
 * trunk, head and legs. A thing no flexoid has is moved by whoever has it: `cord.update(dt)` each frame. The points
 * fall, keep their distance from each other, are slowed by the air and by the ground they lie on, and go no nearer
 * together round a bend than the cord is stiff. A frame that was too long to follow (a tab that was away, a clip put
 * at another moment) lets it hang still where it now is; so does `settle()`. The state is each prop's own: two of the
 * same out of one pack move apart from each other.
 */
/** Where the ground is: a height, or by place. */
using CordGround = Of<double(double x, double z)>;
struct CordAround {
  CordGround ground;
  /** What it does not go through: capsules, seven numbers each (one end, the other end, the radius), in the scene. */
  const Floats* solids = nullptr;
  /** The middle of the fist of the hand the thing is not in, in the scene: what has the cord part way along where `other` is on. */
  Opt<Vec3> other;
};

/**
 * A cord as a mesh with bones, for a renderer that bends it on the card (docs/NATIVE.md, "Props"): how far along it each bone
 * is, two a joint. A vertex of the straight mesh hangs on the two bones it is between, and what is past the end on one more.
 * A cord made of a mesh that has its vertices there (one a bone will do) says in `rows` where they are.
 */
Doubles cordBones(const props::PropCord& def);

class Cord {
 public:
  const Str name;
  const props::PropCord& def;
  /** Where its points are, in the scene: from where it leaves the thing to its far end (and to the end of what hangs there, `PropCord.tip`). */
  List<Vec3> points;
  /** How long it is now, metres in the thing's own measure: `PropCord.length`, or as far as it has run out. */
  double length;
  /** Its ground, where that is not the one of who has the thing: a height, or by place. */
  CordGround ground;
  /** The other hand has it, `PropCord.other` metres along (`Flexoid.propAt` says so for a clip). */
  bool other = false;
  /** How far what is at its end has opened, 0..1 (`PropCord.opens`). It opens as it is swung or flies, and stays so where it was thrown. */
  double open = 0;

  /** (`def` is the prop's own, which stays) */
  Cord(Object3D* object, Str name, const props::PropCord& def, const List<Mesh*>& meshes, const List<Mesh*>& spread = {}, bool mirror = false);
  Cord(const Cord&) = delete;
  Cord& operator=(const Cord&) = delete;

  /** The end is fast to something: a thing of the scene (`at`: where on it, in its own frame) or a place in the scene. */
  Cord& tie(Object3D* to, const Vec3& at = {});
  Cord& tie(const Vec3& to);
  /** Lets go of what the end was fast to (`tie(null)`). */
  Cord& untie();
  struct Throw { double time = 0; bool holds = false; };
  /**
   * The end is thrown to a place in the scene, what hangs at it foremost (its middle comes to that place), and is there in `time` seconds (default: by how far it is), the line
   * running out behind it as far as it goes (`PropCord.runs`). With `holds` it is fast there then (a hook that bites);
   * without, it falls where it is.
   */
  Cord& fly(const Vec3& to, const Throw& o);
  Cord& fly(const Vec3& to) { return fly(to, Throw{}); }
  /**
   * It is whirled: from the hand that swings it, it stands out that way (a direction in the scene) as far as `much` says,
   * 0 not at all to 1. To be said again every frame, the way going round; what the rope makes of it, it makes itself: it
   * comes round after the way and hangs a little under it. `Flexoid.propAt` does it for a clip that whirls one. Nothing: no more.
   */
  Cord& swing(const Opt<Vec3>& way, double much = 1);
  /** What it has at its end is let go of (the stone of a sling), or with `false` is there again. */
  Cord& loose(bool on = true);
  /** Whether the end is on its way somewhere (`fly`), or fast to something. */
  bool flying() const { return flight.has_value(); }
  bool tied() const { return fast.has_value(); }
  /** It is as it was before it was tied or thrown: its own length, its end free, hanging still from the next update. */
  Cord& back();
  /** It hangs still, from the next update on, wherever it is then. */
  Cord& settle();
  /** Move it by a frame. What a `Flexoid` holds is moved by the flexoid. */
  void update(double dt, const CordAround& around = {});
  /**
   * Three rows of four for each ring of its meshes, in the order they were taken, and last for what is past its end: from the
   * mesh as it was drawn, straight, to where it is now, in the thing's own space (of a mirrored thing: the other way round, as
   * the rest of its meshes are). `spread`: for the open shape that comes in the place of the other (`opens.part`), which is
   * drawn together across the cord while it opens.
   */
  Doubles rows(bool spread = false) const;

 private:
  struct Piece {
    /** The straight mesh and its normals, and both as they are when what is at the end has opened (`PropCord.opens`). */
    Floats pos, nor;
    struct Open { Floats pos, nor; };
    Opt<Open> open;
    /** It is the open shape itself (`opens.part`), shown in the place of the other. */
    bool spread = false;
    Mesh* mesh = nullptr;
    /** Which ring of the cord each vertex is on. */
    List<int> ring;
  };
  struct Fast { Object3D* object = nullptr; Vec3 at; };
  struct Flight { Vec3 to, from, way; double t = 0, len = 0; bool holds = false, begun = false; };

  Object3D* object;
  const bool mirror;
  int n;
  Doubles p, q, s, seg, w, air;
  List<Piece> pieces;
  Doubles rings;
  Doubles frames;
  /** The frame of what is past the end, where something hangs there. */
  Opt<std::array<double, 12>> last;
  Vec3 root, rootWas, way, wayWas, hand, handWas, far, farWas;
  Floats solidsWas;
  Vec3 flat{0, 1, 0};
  Opt<Fast> fast;
  Opt<Flight> flight;
  /** Which way what is at the end lies where it has come to hold. */
  Opt<Vec3> lies;
  bool thrown = false;
  double heavy = 0;
  double whirled = 0;
  Vec3 round;
  bool held = false;
  bool fresh = true;
  double size = 1;

  void load(double weight);
  Vec3 end() const;
  void measure();
  void hang(const CordAround& around);
  void move(double dt, const CordAround& around, double drag, double step, bool alike = false);
  void take(Mesh* mesh, bool spread = false);
  void shape(Doubles& out) const;
  void lie();
  void bend(double dt);
  /** How far across the cord the open shape is spread. */
  double wide() const;
};

/** The cords of a prop, in the order it has them; none for a thing without. */
List<Cord*> cordsOf(const Object3D* prop);
/** One cord of a prop, by its name (default: the first). */
Cord* cordOf(const Object3D* prop, std::string_view name = {});

}  // namespace fx
