#pragma once
#include "../anim/hang.h"
#include "../figure.h"
#include "contact.h"

namespace fx::world {

/**
 * What hangs on a flexoid, at run time: a cape, the hem of a long skirt, a robe or a coat, and what hangs by one end (a
 * necklace, a tie, a pouch at the belt, earrings, a ponytail: `HANG_BONES`).
 *
 *   Cloth cloth(flexoid, terrain);
 *   // each frame, after flexoid.update(dt) and whatever else poses the body (a Planter, a Ragdoll):
 *   cloth.update(dt);
 *
 * A baked clip moves the cape as if the body went at the clip's speed through still air, and the hem as the shin. Here
 * the cape is a chain of points in the scene: it falls under gravity, is held back by the air it goes through (so it
 * trails by how the body really moves, swings on when the body stops, and goes with `wind`), is kept behind the back,
 * the seat and the legs, and lies on the ground (`Terrain.ground`) when the body does. A hem hangs from its knee the
 * same way, within what slack the cut of the cloth leaves it round the shin. What hangs by one end swings as it does in
 * a clip (`Swing`), by how the body really moves and stands. Without a `Cloth` everything is as baked.
 * (The figure is not copied: it has to outlive this. The terrain is.)
 */
class Cloth {
 public:
  /** Off: the bones are given back to their clips. */
  bool on = true;
  /** How the air moves, metres a second in the scene. */
  Vec3 wind;
  /** A speed the body has that the scene does not show (a gait played on the spot, a treadmill): the cloth trails as if it went. */
  Vec3 going;
  /** What it found to move: a cape, a hem on either leg, something that hangs by one end. */
  struct { bool cape = false, hem = false, hang = false; } has;
  /** The cape's joints and its end, in the scene (for a debug view and for tests). */
  std::array<Vec3, 5> points;
  Terrain terrain;

  explicit Cloth(Figure& flex, const Terrain& terrain = FLAT());

  /**
   * Reads what is worn: which meshes hang on the cape's bones and how far down the cloth goes, which on a hem's and how
   * much room they leave the shin. `update` does it by itself when the meshes change.
   */
  void refresh();
  /** Puts the cloth where it hangs, still: after the character was put somewhere else. `update` does it for a jump of more than a metre. */
  void reset() { fresh = true; }
  /** After the flexoid's `update` and everything else that poses the body. */
  void update(double dt);

 private:
  struct Hem {
    Object3D *bone, *lower;
    /** Its knee among the legs' joints, and its side: 0 left, 1 right. */
    int knee, side;
    /** Where the hem's end is and was, in the scene. */
    Vec3 at, prev;
    /** How far below the knee the cloth ends, metres, and how far it can swing off the shin before the leg has it, radians. */
    double drop, slack;
  };
  struct Hung { Object3D* bone; int i; };

  Figure& flex;
  double K;
  std::array<Vec3, 5> prev;
  std::array<double, 5> len{};
  List<Object3D*> cape;
  List<Hem> hems;
  List<Hung> hung;
  Opt<anim::Swing> swing;
  /** How the body stood a frame ago and stands now. */
  anim::Stand stood, stand;
  bool odd = false;
  Object3D *chest, *hips;
  std::array<Object3D*, 6> legs;
  /** The meshes that were there when it last looked. */
  List<std::weak_ptr<Geometry>> seen;
  bool looked = false, fresh = true;
  double owed = 0, time = 0;
  bool wasOn = false;
  /** Where the cape hangs from, a frame ago and now, and how far between them this step is. */
  Vec3 from, to;
  double done = 1;
  /** The legs' joints this frame, in the scene: hip, knee, ankle on each side. */
  std::array<Vec3, 6> joint;
  /** How far the cloth in front of each leg lies on it this frame (`settled`). */
  V2 lap{};
  /** The chest and the hips this frame, in the scene, and how the air goes past the body. */
  Vec3 chestP, hipsP, air;
  Quat chestQ, hipsQ;

  bool changed();
  void clear(Vec3& p) const;
  void fall(Vec3& p, Vec3& prev, double hold, double flutter, double phase) const;
  void step();
  void swung(int n);
};

}  // namespace fx::world
