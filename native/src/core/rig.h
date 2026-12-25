#pragma once
#include "bones.h"
#include "bust.h"
#include "params.h"
#include "seat.h"
#include "tube.h"

namespace fx {

enum class TubeName : uint8_t { torso, neck, head, armL, armR, handL, handR, legL, legR, footL, footR };
inline constexpr std::string_view TUBE_NAMES[] = {"torso", "neck", "head", "armL", "armR", "handL", "handR", "legL", "legR", "footL", "footR"};
/** The tube of a name that is put together: `tubeOf(Str("arm") + side)`. `Refused` where there is none. */
TubeName tubeOf(std::string_view name);

/** Measurements in reference space (the character before the height scale). */
struct Dims {
  double hipY = 0;
  double spineY = 0;
  double chestY = 0;
  double shoulderY = 0;
  double neckY = 0;
  double headY = 0;
  double chinY = 0;
  double crownY = 0;
  /** Head height (chin to crown) and head scale. */
  double hh = 0;
  double hs = 0;
  /** Forward offset of the head centre line. */
  double headZ = 0;
  double hipX = 0;
  double shX = 0;
  double elbowX = 0;
  double wristX = 0;
  double handLen = 0;
  double legU = 0;
  double legL = 0;
  double ankleY = 0;
  double toesZ = 0;
  double footLen = 0;
};

struct FingerLayout {
  /** Knuckle (first joint) position. */
  Vec3 base;
  /** Unit direction the straight finger points in. */
  Vec3 dir;
  /** Bone lengths: proximal, intermediate, distal (to the fingertip). */
  V3 len{};
  double radius = 0;
};

/** `Record<TubeName, Tube>`: `t.armL`, `t[TubeName::armL]`, `t["armL"]`. */
struct Tubes {
  Tube torso, neck, head, armL, armR, handL, handR, legL, legR, footL, footR;
  Tube& operator[](TubeName n) { return const_cast<Tube&>(std::as_const(*this)[n]); }
  const Tube& operator[](TubeName n) const;
  const Tube& operator[](std::string_view name) const { return (*this)[tubeOf(name)]; }
};

struct Rig {
  BodyParams params;
  /** Reference space → world scale, so that the crown sits at params.height. */
  double K = 1;
  Dims dims;
  /** Rest joint positions in reference space (model space, not parent-relative), by `Bone`. */
  std::array<Vec3, BONE_COUNT> joints;
  Tubes tubes;
  /** The shape of the bust on the torso, where there is one. A copy of a rig has the same one. */
  std::shared_ptr<Bust> bust;
  /** The cheeks of a full seat, where the Seat slider is over 1. */
  Opt<Cheeks> cheeks;
  /** Left-hand finger layout in reference space (mirror x for the right hand), by `Finger`: `fingers[Finger::Index]`. */
  struct : std::array<FingerLayout, 5> {
    using std::array<FingerLayout, 5>::operator[];
    FingerLayout& operator[](Finger f) { return (*this)[static_cast<size_t>(f)]; }
    const FingerLayout& operator[](Finger f) const { return (*this)[static_cast<size_t>(f)]; }
  } fingers;
  /** Which rig it is: what is worked out for one goes by it (`knownOf`), as in a `WeakMap<Rig, …>`. A copy is the same rig, one built again another. */
  std::shared_ptr<const int> own = std::make_shared<const int>();
};

/** The skeleton and the surfaces of a body. `real`: 0..1, how far its head is a person's and not the comic's (`Style.shape`). */
Rig buildRig(const SomeBody& input = {}, double real = 0);

}  // namespace fx
