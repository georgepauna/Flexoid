#pragma once
#include "../core/math.h"
#include "skel.h"

namespace fx::animals {

/** What a leg does in a pose. Lengths are in leg lengths (`Solver.L`), so a pose fits a mouse and an elephant. */
struct LegPose {
  /** Where the ball of the foot is, from where it stands at rest: to its own outside, up, ahead. */
  double out = 0;
  double up = 0;
  double ahead = 0;
  /** How much the foot lies on the ground (1: flat on it, whatever the leg does; 0: it hangs from the leg). */
  double flat = 1;
  /** The foot's own pitch on the ground, degrees: over 0 the heel (or the back of the hoof) comes up and it stands on its tip. */
  double tip = 0;
  /** The toe curled back under the foot while it is in the air, degrees. */
  double curl = 0;
  /** The last joint before the foot (the wrist, the hock) folded by so many degrees more than the leg's length asks: a foreleg brought forward with its wrist bent. */
  double flex = 0;
  /** How far the last long bone (the cannon bone, the heel to the ball) is laid down flat on the ground: a sitting dog's hind foot, a hare's. */
  double lay = 0;
  /** The knee (or the elbow) turned out, degrees. */
  double splay = 0;
  /** The foot turned out, degrees. */
  double toe = 0;
  /** The leg set by its joints and not by its foot, so much of it (0 to 1): degrees for each bone from the hip down and the toe last, over 0 swinging what is below it forward and up. */
  double free = 0;
  List<double> joints;
};
/** `Partial<LegPose>`: what is said of it. */
struct LegSet {
  Opt<double> out, up, ahead, flat, tip, curl, flex, lay, splay, toe, free;
  List<double> joints;
};
/** What `APose.shift` adds. */
struct LegShift { Opt<double> out, up, ahead, tip, flex, splay, toe; };

/** A turn of the neck, the head, the trunk: degrees up, to its left, and tilted (its left ear down). */
struct Turn { double up = 0, left = 0, tilt = 0; };

/** Bones by name with what is said of each: the turns and the scales of a pose. */
template <class T> struct ByBone : Named<T> {
  /** Null where there is none. */
  T* get(std::string_view bone) { return this->find(bone); }
  const T* get(std::string_view bone) const { return this->find(bone); }
  ByBone& set(std::string_view bone, const T& v) { if (T* t = this->find(bone)) *t = v; else this->emplace_back(Str(bone), v); return *this; }
  /** `delete` */
  bool remove(std::string_view bone) { for (size_t i = 0; i < this->size(); i++) if ((*this)[i].first == bone) { this->erase(this->begin() + i); return true; } return false; }
  using Named<T>::Base::operator[];
};

/**
 * One moment of a clip, said in an animal's own words: where the trunk is, what the legs, the neck, the tail and the
 * ears do. Everything starts at rest (standing as it is modelled) in every frame; angles are degrees, lengths leg
 * lengths. What is called twice adds up.
 */
class APose {
 public:
  const Skel& skel;
  /** The trunk moved: to its left, up, ahead, in leg lengths; and turned about the root: nose up, to the left, rolled (left side up). */
  double x = 0, y = 0, z = 0, up = 0, left = 0, roll = 0;
  /** So much (0 to 1) of the trunk's height is given by the ground: it lies on it with whatever is lowest, `sink` leg lengths into it. */
  double lie = 0;
  double sink = 0;
  /**
   * The muzzle brought to a height over the ground (`y`, leg lengths), `k` of the way from where the head is, the head
   * pointing `pitch` degrees up (under 0: down). The solver finds how far the neck has to bend for it, and where the
   * neck is too short, how far the forehand has to come down between spread legs. `bend` is the most the neck bends,
   * in degrees all together. For eating, drinking, sniffing. (`p.muzzle = {}` is none: `if (p.muzzle)`.)
   */
  struct Muzzle { double k = NaN, y = 0, pitch = 0; Opt<double> bend; explicit operator bool() const { return k == k; } };
  Muzzle muzzle;
  /** The tail may go through the ground (it is water, or air). */
  bool through = false;
  /** How deep it lies in the water: when all the rest is done, the whole of it is let down by so many leg lengths (`waterline`). In a clip of the kind `water` the surface is y = 0. */
  double draft = 0;
  Named<LegPose> legs;
  ByBone<Quat> turns;
  /** Bones made bigger or smaller, for a breath or a throat (use sparingly: a bone's children go with it). */
  ByBone<V3> scales;
  /** What `jaw` has come to: the solver takes off it what the mouth is open by as it is modelled. */
  double gape = 0;
  double shut = 0;

  explicit APose(const Skel& skel) : skel(skel) { for (const LegDef& l : skel.legs) legs.emplace_back(l.id, LegPose()); }

  /** Any bone turned about the animal's own axes, degrees: over 0 about X the front goes down, about Y to the left, about Z the left side up. A bone that is not there is no error. */
  APose& turn(std::string_view bone, double x, double y = 0, double z = 0);
  /** Both of a pair, the right one as the left one's mirror image. */
  APose& both(std::string_view name, double x, double y = 0, double z = 0);
  /** The neck, all of its bones together. */
  APose& neck(const Turn& t) { return spread(skel.roles.neck, t); }
  APose& head(const Turn& t) { return spread({skel.roles.head}, t); }
  /** The head kept looking as it did (`much` of it) whatever neck and trunk have done up and down: call it after them. */
  APose& level(double much = 1);
  /** The back: `arch` over 0 rounds it up as a cat does, under 0 lets it sag; `left` bends the whole trunk into a curve; `twist` turns the shoulders against the hips. */
  struct Spine { double arch = 0, left = 0, twist = 0; };
  APose& spine(const Spine& o);
  /** The hips tucked under (over 0) or tipped up behind, and turned. */
  APose& hips(double tuck, double left = 0, double roll = 0) { return turn(skel.roles.back.back(), -tuck, -left, roll); }
  /**
   * The tail: `up` and `left` move all of it as one stiff piece from its root, `curl` bends it up along its length and
   * `sweep` to the left; `wave` is a wave that runs down it (degrees a bone), `at` where in its round it is (0 to 1), `turns` how much of a round lies on the tail.
   */
  struct Tail { double up = 0, left = 0, curl = 0, sweep = 0, wave = 0, at = 0, turns = 0.5, dip = 0; };
  APose& tail(const Tail& o);
  /** The jaw open, degrees from shut. */
  APose& jaw(double open) { if (!skel.roles.jaw.empty()) gape += open; return *this; }
  /** The eyes shut, 0 to 1. */
  APose& blink(double shut) { this->shut = max(this->shut, shut); return *this; }
  /** Where the eyes look, degrees. */
  APose& look(double left, double up = 0);
  /** The ears: `back` laid back (under 0: pricked forward), `out` let down to the sides, `turn` their openings turned outward. One `side` ('L', 'R'), or both. */
  struct Ears { double back = 0, out = 0, turn = 0; };
  APose& ears(const Ears& o, char side = 0);
  /** Some of a leg's pose set: `p.leg("FL", {.up = 0.2})`; several legs: `p.leg("F", …)` (both fore), `"H"`, `"*"`. */
  APose& leg(std::string_view id, const LegSet& o);
  /** The same, added to what is there. */
  APose& shift(std::string_view id, const LegShift& o);
  /** So much of the way (0 to 1) from this pose to another. */
  APose& toward(const APose& o, double k);
  /** Breathing: the chest and the neck a little up and down, `at` in rounds. */
  APose& breathe(double at, double much = 1);

 private:
  APose& spread(const List<Str>& bones, const Turn& t);
  /** Whether `id` means the leg at this place. */
  bool means(std::string_view id, int leg) const;
};

/** One solved frame: where the root is (reference units), every bone's own turn, and what the legs could not do. */
struct AFrame {
  Vec3 root;
  List<Quat> q;
  List<Opt<V3>> scale;
  /** By leg: how far its foot is from where it was asked for, in leg lengths (0 where it reaches). */
  Named<double> short_;
};

/** Points of the skin with their bones, for the solver to know how low a body lies. */
struct Probes {
  Floats at;
  std::vector<uint16_t> si;
  Floats sw;
};

/**
 * Turns poses into bones: the trunk first, then each leg brought to where its foot is asked for. A leg folds and
 * stretches in all its joints at once, each by its share (`LegDef.fold`), as the tendons of a real one have it do.
 */
class Solver {
 public:
  /** The leg length poses are measured in: from the ground to the hip, the mean of the legs. */
  double L = 1;
  /** Half as thick as the tail is at each of its joints: how high they lie on the ground (reference units). */
  List<double> tailThick;
  /** The end of the muzzle: its bone and where it is from that bone's joint. */
  struct Nose { int bone = 0; Vec3 at; };
  Opt<Nose> nose;
  const Skel& skel;

  /** `probes` may be null, and stays the caller's. */
  explicit Solver(const Skel& skel, double jawOpen = 0, double lidShut = 80, const Probes* probes = nullptr);
  /** What is at `v` from a bone's joint as modelled, moved as that bone is after the last `solve`. */
  Vec3& carry(int bone, Vec3& v) const;
  /** Where a bone is after the last `solve`: its joint and its turn in the animal's space (reference units). */
  struct Where { Vec3 p; Quat q; bool scaled = false; Mat4 m; };
  const Where& bone(std::string_view name) const { return world[skel.index[name]]; }
  /** The pose's legs are spread where a muzzle is brought down that the neck is too short for. */
  AFrame solve(APose& p);

 private:
  struct LegRest {
    const LegDef* def = nullptr;
    List<int> bones;
    int toe = 0, hang = 0;
    /** From joint to joint, as it stands; the axes it folds about, and how far each joint is bent. */
    List<Vec3> v, axis;
    List<double> bent;
    Vec3 ball;
    List<double> fold;
    double length = 0;
  };
  double jawOpen, lidShut;
  const Probes* probes;
  List<LegRest> legs;
  List<Vec3> off;
  /** Where each bone is and how it is turned; `m` as well where it or one before it is scaled, which goes down the whole chain. */
  List<Where> world;

  void walk(const AFrame& f);
  double lowest() const;
  void stoop(AFrame& f, APose& p, const APose::Muzzle& m);
  void lay(AFrame& f);
  void leg(const LegRest& l, const LegPose& g, AFrame& f, bool through);
};

// ---- shapes of time ---------------------------------------------------------------------------------------------------------------------------
/** The draft of one that swims with its head up: the water comes to the root of its neck, or `at` of the way from there down to the root of its body. */
double waterline(const Skel& skel, double L, double at = 0);
/** The draft of one that is under water with all of it. */
double submerged(const Skel& skel, double L);
/** A value through keys [time, value], eased from one to the next with no jump in speed; held before the first and after the last. */
double keys(double t, const V2* k, int n);
inline double keys(double t, std::initializer_list<V2> k) { return keys(t, k.begin(), static_cast<int>(k.size())); }
inline double keys(double t, const List<V2>& k) { return keys(t, k.data(), static_cast<int>(k.size())); }
/** 0 before `a`, 1 after `b`, eased. */
inline double ramp(double t, double a, double b) { return smoothstep(a, b, t); }
/** Up from `a` to `b`, held, and down from `c` to `d`. */
inline double hold(double t, double a, double b, double c, double d) { return smoothstep(a, b, t) * (1 - smoothstep(c, d, t)); }
/** A wave: `at` in rounds. */
inline double wave(double at) { return sin(TAU * at); }
/** Eyes that blink at these seconds: how far shut they are. */
inline double blinks(double t, const List<double>& at) { double m = 0; for (double a : at) m = max(m, hold(t, a - 0.07, a, a + 0.04, a + 0.15)); return m; }
template <class... A> requires(std::is_arithmetic_v<A> && ...) double blinks(double t, A... at) { double m = 0; ((m = max(m, hold(t, at - 0.07, at, at + 0.04, at + 0.15))), ...); return m; }
/** What swings on after a stop: from 1, `hz` times a second, dying out over about `last` seconds. */
inline double ring(double t, double hz, double last) { return t <= 0 ? 0 : exp((-3 * t) / last) * cos(TAU * hz * t); }

}  // namespace fx::animals
