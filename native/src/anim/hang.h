#pragma once
#include "pose.h"

namespace fx::anim {

// What hangs on a body (HANG_BONES): each a weight on a string of its own length, that falls, swings on when the body
// stops, and is kept off the body it hangs on. The clips have it baked in (`swingAll`); a `Cloth` works the same out as
// the scene goes (`Swing.step`).

/** Steps a second the weights are moved by. */
inline constexpr double RATE = 60;

/** The parts of the body something hangs from: chest, head and hips. */
inline constexpr Bone ON[] = {Chest, Head, Hips};
/** Something of each of them: `s.at[Chest]`, `s.q[Hips]`. */
template <class T> struct PerPart {
  T chest{}, head{}, hips{};
  T& operator[](Bone on) { return on == Chest ? chest : on == Head ? head : hips; }
  const T& operator[](Bone on) const { return on == Chest ? chest : on == Head ? head : hips; }
};

/** Where the body is, for what hangs on it: metres, in the scene or in the character's space. */
struct Stand {
  /** The joints of the chest, the head and the hips, and how they are turned. */
  PerPart<Vec3> at;
  PerPart<Quat> q;
  /** Hip joint and knee, left and right. */
  std::array<Vec3, 4> legs;
};

/** Everything that hangs on one body, and how it hangs now. */
class Swing {
 public:
  /** How each of `HANG_BONES` is turned, from the bone it hangs on. */
  std::array<Quat, std::size(HANG_BONES)> q{};

  explicit Swing(const Rig& rig);
  Swing(const Swing&);
  Swing& operator=(const Swing&);
  ~Swing();

  /** Put everything where it hangs at rest on the body as it stands, still. */
  void reset(const Stand& s);
  /** Holds back what does not hang as it did a round of a loop ago (`was`, in the order of `HANG_BONES`), each time more; tells whether anything had to be. */
  bool calm(const std::array<Quat, std::size(HANG_BONES)>& was);
  /** Which of `HANG_BONES` are moved: all of them, or what is named (and what that hangs on). */
  void only(const List<Bone>* names);
  /** Take everything along by as much as the character was moved. */
  void shift(const Vec3& by);
  /** One step of `h` seconds: `air`, how the air goes; `floor`, how high the ground is. */
  void step(double h, const Stand& s, const Vec3& air, const Fn<double(double x, double z, double y)>& floor);

 private:
  struct Weight;
  struct Outline;
  struct Hung { Vec3 at; Quat q; };
  std::shared_ptr<const Outline> line;
  List<Weight> weights;
  List<Vec3> p, v;
  List<bool> touch;
  double K, legR;
  PerPart<Vec3> spots;

  Hung root(int i, const Stand& s) const;
  static void within(const Weight& w, Vec3& d, const Quat& qw, const Quat& qi);
  bool keep(const Weight& w, const Stand& s, const Fn<double(double, double, double)>& floor, const Vec3& at, const Quat& qw, Vec3& d) const;
};

/**
 * How everything that hangs on the body hangs in each frame of a clip, on its bones: what is let go of swings on, what
 * is long comes after, and in a loop the last frame leads into the first. `speed`: how fast the clip goes, `heading`
 * which way (degrees from ahead to the left), so that hair is left behind in a run.
 */
void swingAll(List<Frame>& frames, const Rig& rig, double dt, bool loop, double speed = 0, double heading = 0, Opt<double> travels = {});

}  // namespace fx::anim
